// moabuli.com/api/auto-log 받아 넘기기 (2026-12-19) — 아이폰 단축어·안드로이드 자동화가 결제 알림 글을 보내면
// Supabase Edge Function auto-log로 그대로 넘긴다(전용 키 확인·읽기·저장은 거기서).
// 키는 헤더(Authorization: Bearer)나 주소 끝(/api/auto-log/<키>) 어느 쪽으로 와도 된다 —
// 주소에 넣으면 단축어에서 헤더를 만드는 단계가 없어진다 (12-19 결영 "단축어 만드는 방법이 넘 어렵다").
import { SUPABASE_KEY, SUPABASE_URL } from './supabase'

const MAX_BODY = 8_000

export async function forwardAutoLog(request: Request, keyInPath?: string): Promise<Response> {
  const body = await request.text()
  if (body.length > MAX_BODY)
    return Response.json({ ok: false, error: '보낸 내용이 너무 길어요' }, { status: 413 })
  const auth = keyInPath ? `Bearer ${keyInPath}` : (request.headers.get('authorization') ?? '')
  const res = await fetch(`${SUPABASE_URL}/functions/v1/auto-log`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: auth,
      'Content-Type': request.headers.get('content-type') ?? 'text/plain',
    },
    body,
  })
  return new Response(await res.text(), {
    status: res.status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })
}

export const getNotAllowed = (): Response =>
  Response.json(
    {
      ok: false,
      error: '결제 알림은 POST로 보내 주세요. 설정 → 결제 알림 자동 기록에 쓰는 법이 있어요',
    },
    { status: 405 },
  )
