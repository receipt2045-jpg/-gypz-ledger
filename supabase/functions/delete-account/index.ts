// 회원 탈퇴 — Supabase Edge Function (2026-11-26, 보안 점검 확인 필요 8·9·10번)
//
// 예전 탈퇴는 delete_my_account RPC(가계부 멤버에서 빼기)만 해서 로그인 계정(auth.users)이 남았다.
// 같은 계정으로 다시 로그인되고, 계정에 묶인 기록(가치관 답변·리포트 신청·질문 등)도 남았다 —
// 개인정보처리방침의 "탈퇴하면 바로 파기"와 달랐다.
// 이제: 본인 확인 → delete_my_account(본인 권한) → 푸시 데이터 → 혼자 쓰던 가계부면 주식 사진도 → 계정 삭제.
// 계정을 지우면 user_id로 묶인 표는 on delete cascade / set null로 함께 정리된다.
// 설정(Secrets): 기본 제공 SUPABASE_URL · SUPABASE_ANON_KEY · SUPABASE_SERVICE_ROLE_KEY.
// 2026-12-21 Apple 연결 끊기(심사 5.1.1(v)): 아이폰 앱이 Apple 창에서 받은 일회용 코드(appleCode)를 보내면
// Apple에서 토큰으로 바꿔 바로 끊는다. 필요한 Secrets — APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY(.p8 내용 통째로),
// APPLE_CLIENT_ID(없으면 moabuli.app). 없거나 실패해도 탈퇴는 그대로 한다(로그만 남김).
import { createClient } from 'npm:@supabase/supabase-js@2'
import { importPKCS8, SignJWT } from 'npm:jose@5'

/** Apple 일회용 코드 → refresh token → 연결 끊기. 성공하면 true */
async function revokeApple(code: string): Promise<boolean> {
  const team = Deno.env.get('APPLE_TEAM_ID')
  const kid = Deno.env.get('APPLE_KEY_ID')
  const pem = Deno.env.get('APPLE_PRIVATE_KEY')
  const clientId = Deno.env.get('APPLE_CLIENT_ID') || 'moabuli.app'
  if (!team || !kid || !pem) {
    console.warn('[delete-account] Apple 열쇠가 없어 연결 끊기는 건너뜀')
    return false
  }
  // 한 줄로 붙여 넣어 \n 글자가 된 경우도 받는다
  const key = await importPKCS8(pem.replaceAll('\\n', '\n'), 'ES256')
  const secret = await new SignJWT({})
    .setProtectedHeader({ alg: 'ES256', kid })
    .setIssuer(team)
    .setSubject(clientId)
    .setAudience('https://appleid.apple.com')
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(key)
  const form = (o: Record<string, string>) =>
    new URLSearchParams({ client_id: clientId, client_secret: secret, ...o })
  const headers = { 'Content-Type': 'application/x-www-form-urlencoded' }
  const tokenRes = await fetch('https://appleid.apple.com/auth/token', {
    method: 'POST',
    headers,
    body: form({ grant_type: 'authorization_code', code }),
  })
  const tok = (await tokenRes.json().catch(() => ({}))) as {
    refresh_token?: string
    access_token?: string
    error?: string
  }
  const token = tok.refresh_token ?? tok.access_token
  if (!token) {
    console.warn('[delete-account] Apple 토큰 교환 실패', tokenRes.status, tok.error)
    return false
  }
  const revokeRes = await fetch('https://appleid.apple.com/auth/revoke', {
    method: 'POST',
    headers,
    body: form({ token, token_type_hint: tok.refresh_token ? 'refresh_token' : 'access_token' }),
  })
  if (!revokeRes.ok) console.warn('[delete-account] Apple 연결 끊기 실패', revokeRes.status)
  return revokeRes.ok
}

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, 'Content-Type': 'application/json' },
    })

  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '')
    const { data: auth } = await admin.auth.getUser(token)
    const user = auth?.user
    if (!user) return json({ error: 'login' }, 401)

    // 본인 권한으로 부른다 — RPC 안의 auth.uid()가 이 사람이어야 한다
    const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false },
    })

    const { data: mem } = await admin
      .from('household_members')
      .select('household_id')
      .eq('user_id', user.id)
      .maybeSingle()

    const { error: leaveErr } = await asUser.rpc('delete_my_account')
    if (leaveErr) {
      console.error('[delete-account] delete_my_account', leaveErr)
      return json({ error: 'leave' }, 500)
    }
    const { error: pushErr } = await asUser.rpc('delete_my_push_data')
    if (pushErr) console.warn('[delete-account] delete_my_push_data', pushErr) // 계정 삭제로도 cascade된다

    // 혼자 쓰던 가계부가 사라졌으면 그 가계부의 주식 사진도 지운다 (스토리지는 cascade가 안 된다)
    if (mem?.household_id) {
      const hid = mem.household_id as string
      const { count } = await admin
        .from('households')
        .select('id', { count: 'exact', head: true })
        .eq('id', hid)
      if (!count) {
        const bucket = admin.storage.from('stock-photos')
        for (let round = 0; round < 20; round++) {
          const { data: files, error } = await bucket.list(hid, { limit: 100 })
          if (error || !files?.length) break
          const { error: rmErr } = await bucket.remove(files.map((f) => `${hid}/${f.name}`))
          if (rmErr) {
            console.warn('[delete-account] photo remove', rmErr)
            break
          }
        }
      }
    }

    // Apple로 가입한 계정 — Apple 쪽 연결도 끊는다 (실패해도 탈퇴는 계속)
    const body = (await req.json().catch(() => ({}))) as { appleCode?: unknown }
    if (typeof body.appleCode === 'string' && body.appleCode && body.appleCode.length < 2000) {
      await revokeApple(body.appleCode).catch((e) => console.warn('[delete-account] Apple', e))
    }

    const { error: delErr } = await admin.auth.admin.deleteUser(user.id)
    if (delErr) {
      console.error('[delete-account] deleteUser', delErr)
      return json({ error: 'user' }, 500)
    }
    return json({ ok: true })
  } catch (err) {
    console.error('[delete-account]', err)
    return json({ error: 'failed' }, 500)
  }
})
