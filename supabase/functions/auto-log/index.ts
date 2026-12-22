// 결제 알림 자동 기록 — Supabase Edge Function (2026-12-19)
//
// 아이폰 단축어(앱 알림·문자 자동화)나 안드로이드 자동화 앱이 결제 알림 글을 보낸다.
//   POST /functions/v1/auto-log  (moabuli.com/api/auto-log 가 그대로 넘겨줌)
//   Authorization: Bearer <설정에서 받은 내 전용 키>
//   { "raw_text": "...알림 글...", "source": "ios_shortcut_push", "received_at": "2026-12-19T18:42:05+09:00" }
// 읽은 값만 '알림으로 온 결제' 확인함(auto_log_inbox)에 넣는다. 알림 원문은 저장하지 않는다.
// 기록(confessions)은 앱이 열려 있을 때 바로 적는다(src/lib/autoLogApply.ts). 같은 알림이 동시에 두 번 와
// 아래 3분 확인을 둘 다 지나도 앱이 한 번만 적는다.
//
// Verify JWT는 꺼야 한다(로그인 토큰이 아니라 전용 키로 부른다). 키 확인은 아래에서 한다.
// 결제를 받으면 그 사람 안드로이드 앱에 '다이소 9,000원 적었어요' 알림을 보낸다(2026-12-23).
// 앱이 알림을 직접 읽어 보낸 결제(source: android_app)는 푸시 대신 답에 notice를 담는다 — 앱이 [수정][되돌리기]를 붙여 띄운다.
// 그 되돌리기는 { "action": "undo", "id": "..." } 로 온다. 내가 결제한 건만 되돌릴 수 있다.
//
// 설정(Secrets): FIREBASE_SERVICE_ACCOUNT(push-dispatch와 같은 것, 없으면 알림만 안 간다)
// 배포: functions deploy auto-log --no-verify-jwt
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js'
import { parseAutoLog, type AutoLogItem } from '../_shared/autoLogParse.ts'
import { autoLogPush } from '../_shared/autoLogPush.ts'
import { createFcmSender, sendToUser } from '../_shared/fcm.ts'

/** 한 집에 하루 이만큼만 받는다 — 키가 새어도 확인함이 넘치지 않게 */
const DAILY_LIMIT = 300
/** 같은 사람·같은 금액이 이 시간 안에 또 오면 같은 결제 (카드 앱 푸시 + 페이 알림 + 문자) */
const DUP_MS = 3 * 60 * 1000
/** 취소 알림이 오면 이 기간 안의 같은 금액 대기 건을 지운다 */
const CANCEL_MS = 3 * 24 * 60 * 60 * 1000

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  })

async function sha256(s: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

interface Owner {
  user_id: string
  household_id: string
  member_no: number
}

/** '적었어요'를 띄울지 — 설정에서 껐거나 겹친 결제면 안 띄운다. 알림 설정을 만든 적이 없으면 띄운다 */
async function wantsNotice(db: SupabaseClient, owner: Owner, id: string, it: AutoLogItem) {
  const { data: prefs } = await db
    .from('notification_prefs')
    .select('auto_log_on')
    .eq('user_id', owner.user_id)
    .maybeSingle()
  if (prefs?.auto_log_on === false) return false
  // 같은 알림이 동시에 두 번 들어오면 둘 다 저장될 수 있다 — 먼저 들어온 건만 알린다
  const at = new Date(it.paidAt).getTime()
  const { data: first } = await db
    .from('auto_log_inbox')
    .select('id')
    .eq('household_id', owner.household_id)
    .eq('member_no', owner.member_no)
    .eq('amount', it.amount)
    .neq('status', 'cancelled')
    .gte('paid_at', new Date(at - DUP_MS).toISOString())
    .lte('paid_at', new Date(at + DUP_MS).toISOString())
    .order('created_at')
    .order('id')
    .limit(1)
  return first?.[0]?.id === id
}

/**
 * 알림의 [되돌리기] — 앱을 열지 않아도 가계부에서 지운다.
 * 아직 안 적은 건은 버리고, 적은 건은 기록을 지운 뒤 cancelled로 둔다 — 열려 있는 앱이 보고 화면에서도 지운다.
 */
async function undo(db: SupabaseClient, owner: Owner, id: string): Promise<boolean> {
  const mine = (from: string, to: string) =>
    db
      .from('auto_log_inbox')
      .update({ status: to })
      .eq('id', id)
      .eq('household_id', owner.household_id)
      .eq('member_no', owner.member_no)
      .eq('status', from)
      .select('id')
  const waiting = await mine('pending', 'dismissed')
  if (waiting.error) return false
  if (waiting.data.length) return true
  const logged = await mine('done', 'cancelled')
  if (logged.error) return false
  if (logged.data.length) {
    const { error } = await db
      .from('confessions')
      .delete()
      .eq('id', id)
      .eq('household_id', owner.household_id)
    return !error
  }
  // 이미 되돌렸거나 취소된 건이면 된 것으로 답한다
  const { data } = await db
    .from('auto_log_inbox')
    .select('id')
    .eq('id', id)
    .eq('household_id', owner.household_id)
    .eq('member_no', owner.member_no)
    .maybeSingle()
  return Boolean(data)
}

/** 쓴 사람 폰에 '적었어요' 푸시. 알림이 안 가도 기록은 그대로다 — 오류는 로그만 남긴다 */
async function notifyLogged(db: SupabaseClient, owner: Owner, id: string, it: AutoLogItem) {
  try {
    const { data: tokens } = await db
      .from('push_tokens')
      .select('token')
      .eq('user_id', owner.user_id)
    if (!tokens?.length || !(await wantsNotice(db, owner, id, it))) return

    const sender = createFcmSender(JSON.parse(Deno.env.get('FIREBASE_SERVICE_ACCOUNT') ?? ''))
    const r = await sendToUser(
      sender,
      tokens.map((t) => t.token as string),
      autoLogPush(it, id),
    )
    if (r.invalid.length) await db.from('push_tokens').delete().in('token', r.invalid)
    console.log(JSON.stringify({ push: { ok: r.ok, errors: r.errors, invalid: r.invalid.length } }))
  } catch (err) {
    console.error('[auto-log] 알림', err instanceof Error ? err.name : 'unknown')
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ ok: false, error: 'POST로 보내 주세요' }, 405)

  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim()
  if (!/^moa_[0-9a-f]{48}$/.test(token)) return json({ ok: false, error: '전용 키가 없어요' }, 401)

  // 단축어에서 본문을 JSON으로 고르든, 알림 글을 그대로(파일) 보내든 받는다 — 만드는 단계를 줄이려고
  const text = (await req.text()).slice(0, 8000)
  let body: {
    raw_text?: unknown
    text?: unknown
    source?: unknown
    received_at?: unknown
    action?: unknown
    id?: unknown
  } = {}
  let raw = ''
  try {
    const v = JSON.parse(text)
    if (v && typeof v === 'object') {
      body = v
      raw = String(
        body.raw_text ?? body.text ?? Object.values(v).find((x) => typeof x === 'string') ?? '',
      )
    } else raw = String(v ?? '')
  } catch {
    raw = text
  }
  raw = raw.slice(0, 1000)
  const source = String(body.source ?? '').slice(0, 40) || null
  const recv = new Date(String(body.received_at ?? ''))
  const now = Date.now()
  // 받은 시각이 없거나 이상하면(하루 넘게 어긋나면) 지금
  const received =
    Number.isNaN(recv.getTime()) || Math.abs(recv.getTime() - now) > 86_400_000
      ? new Date(now)
      : recv

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: owner } = await db
    .from('auto_log_tokens')
    .select('user_id, household_id, member_no')
    .eq('token_hash', await sha256(token))
    .maybeSingle()
  if (!owner)
    return json(
      { ok: false, error: '키가 맞지 않아요. 모아불리 설정에서 새 키를 받아 주세요' },
      401,
    )
  const hid = owner.household_id as string
  const no = owner.member_no as number
  await db
    .from('auto_log_tokens')
    .update({ last_used_at: new Date().toISOString() })
    .eq('user_id', owner.user_id)

  if (body.action === 'undo') {
    const id = String(body.id ?? '')
    if (!/^[0-9a-f-]{36}$/i.test(id) || !(await undo(db, owner as Owner, id)))
      return json({ ok: false, error: '되돌리지 못했어요' }, 404)
    return json({ ok: true, undone: true })
  }

  // 키부터 확인한 뒤에 본다 — 단축어에서 ▶로 시험하면(알림 없음) 키가 맞는지 이 답으로 알 수 있게
  if (!raw.trim())
    return json(
      { ok: false, error: '알림 글이 비어 있어요 (키는 맞아요. 결제 알림이 오면 기록돼요)' },
      400,
    )

  const parsed = parseAutoLog(raw, received)
  if (!parsed.ok) {
    if (parsed.reason === 'cancel') {
      // 같은 금액 건을 '취소됨'으로 — 이미 가계부에 적은 건(done)이면 앱이 그 기록을 지운다 (2026-12-20 바로 적기)
      const { data: rows } = await db
        .from('auto_log_inbox')
        .select('id, paid_at')
        .eq('household_id', hid)
        .eq('member_no', no)
        .eq('amount', parsed.amount)
        .in('status', ['pending', 'done'])
        .gte('paid_at', new Date(received.getTime() - CANCEL_MS).toISOString())
        .order('paid_at', { ascending: false })
        .limit(1)
      if (rows?.length) {
        // 같은 알림이 두 번 들어와 겹친 건(3분 안)도 함께 — 어느 쪽이 가계부에 적혔든 지워지게
        const t = new Date(rows[0].paid_at as string).getTime()
        await db
          .from('auto_log_inbox')
          .update({ status: 'cancelled' })
          .eq('household_id', hid)
          .eq('member_no', no)
          .eq('amount', parsed.amount)
          .in('status', ['pending', 'done'])
          .gte('paid_at', new Date(t - DUP_MS).toISOString())
          .lte('paid_at', new Date(t + DUP_MS).toISOString())
      }
      return json({ ok: true, skipped: 'cancel', cancelled: rows?.length ?? 0 })
    }
    // 결제가 아닌 알림은 조용히 넘긴다 (단축어가 오류 창을 띄우지 않게 200)
    return json({ ok: true, skipped: parsed.reason })
  }
  const it = parsed.item

  const { count } = await db
    .from('auto_log_inbox')
    .select('id', { count: 'exact', head: true })
    .eq('household_id', hid)
    .gte('created_at', new Date(now - 86_400_000).toISOString())
  if ((count ?? 0) >= DAILY_LIMIT)
    return json({ ok: false, error: '오늘 받을 수 있는 알림을 다 받았어요' }, 429)

  const at = new Date(it.paidAt).getTime()
  const { data: dup } = await db
    .from('auto_log_inbox')
    .select('id')
    .eq('household_id', hid)
    .eq('member_no', no)
    .eq('amount', it.amount)
    .gte('paid_at', new Date(at - DUP_MS).toISOString())
    .lte('paid_at', new Date(at + DUP_MS).toISOString())
    // 취소된 건은 빼고 본다 — 결제했다 취소하고 바로 다시 결제하면(12-20 쿠팡) 새 결제가 묻히지 않게
    .neq('status', 'cancelled')
    .limit(1)
  if (dup?.length) return json({ ok: true, duplicate: true })

  const { data: saved, error } = await db
    .from('auto_log_inbox')
    .insert({
      household_id: hid,
      member_no: no,
      amount: it.amount,
      merchant: it.merchant || null,
      hint: it.hint || null,
      pay: it.pay || null,
      paid_at: it.paidAt,
      source,
    })
    .select('id')
    .single()
  if (error) return json({ ok: false, error: '저장하지 못했어요' }, 500)
  const id = saved.id as string
  let notice: { title: string; body: string } | undefined
  if (source === 'android_app') {
    if (await wantsNotice(db, owner as Owner, id, it).catch(() => false)) {
      const p = autoLogPush(it, id)
      notice = { title: p.title, body: p.body }
    }
  } else {
    // 답은 먼저 돌려주고 알림은 뒤에서 보낸다 — 단축어·자동화 앱이 기다리지 않게
    // @ts-expect-error EdgeRuntime은 Supabase Edge에만 있다
    EdgeRuntime.waitUntil(notifyLogged(db, owner as Owner, id, it))
  }

  return json({
    ok: true,
    id,
    notice,
    parsed: {
      amount: it.amount,
      merchant: it.merchant,
      category: it.hint,
      who: no === 1 ? '남편' : '아내',
      how: it.pay,
      status: 'auto_logged',
    },
  })
})
