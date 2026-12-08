// 지운 가계부의 주식 사진 정리 — Supabase Edge Function (2026-12-08, 보안 점검 확인 필요 10번)
//
// 사진 파일(stock-photos 버킷)은 표와 달리 가계부를 지워도 함께 지워지지 않는다.
// 배우자 가계부로 옮기기(switch_household)는 혼자 쓰던 가계부를 지우는데, 지운 뒤엔
// 그 사람이 더는 멤버가 아니라 사진에 손댈 권한도 없다. 그래서 앱이 옮긴 직후 이 함수를 부른다.
// 안전장치: 로그인한 사람만, 그리고 '이미 없어진 가계부'의 폴더만 지운다 — 있는 가계부 사진은 절대 안 건드린다.
// 설정(Secrets): 기본 제공 SUPABASE_URL · SUPABASE_SERVICE_ROLE_KEY만 쓴다.
import { createClient } from 'npm:@supabase/supabase-js@2'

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
    const admin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )
    const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '')
    const { data: auth } = await admin.auth.getUser(token)
    if (!auth?.user) return json({ error: 'login' }, 401)

    const { householdId } = await req.json().catch(() => ({}))
    const hid = String(householdId ?? '')
    if (!/^[0-9a-f-]{36}$/i.test(hid)) return json({ error: 'id' }, 400)

    // 아직 있는 가계부면 손대지 않는다
    const { count, error: cntErr } = await admin
      .from('households')
      .select('id', { count: 'exact', head: true })
      .eq('id', hid)
    if (cntErr) return json({ error: 'failed' }, 500)
    if (count) return json({ skipped: 'exists' })

    const bucket = admin.storage.from('stock-photos')
    let removed = 0
    for (let round = 0; round < 20; round++) {
      const { data: files, error } = await bucket.list(hid, { limit: 100 })
      if (error || !files?.length) break
      const { error: rmErr } = await bucket.remove(files.map((f) => `${hid}/${f.name}`))
      if (rmErr) {
        console.warn('[sweep-photos] remove', rmErr)
        break
      }
      removed += files.length
    }
    return json({ ok: true, removed })
  } catch (err) {
    console.error('[sweep-photos]', err)
    return json({ error: 'failed' }, 500)
  }
})
