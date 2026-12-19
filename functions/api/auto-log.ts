// Cloudflare Pages 함수 — moabuli.com/api/auto-log (2026-12-19)
// 아이폰 단축어·안드로이드 자동화가 결제 알림 글을 보내는 주소. 모아불리 주소로 받아서
// Supabase Edge Function auto-log로 그대로 넘긴다(전용 키 확인·읽기·저장은 거기서).
import { SUPABASE_KEY, SUPABASE_URL } from '../_lib/supabase'

interface Ctx {
  request: Request
}

const MAX_BODY = 8_000

export const onRequestPost = async ({ request }: Ctx): Promise<Response> => {
  const body = await request.text()
  if (body.length > MAX_BODY)
    return Response.json({ ok: false, error: '보낸 내용이 너무 길어요' }, { status: 413 })
  const res = await fetch(`${SUPABASE_URL}/functions/v1/auto-log`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: request.headers.get('authorization') ?? '',
      'Content-Type': 'application/json',
    },
    body,
  })
  return new Response(await res.text(), {
    status: res.status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })
}

export const onRequestGet = async (): Promise<Response> =>
  Response.json(
    {
      ok: false,
      error: '결제 알림은 POST로 보내 주세요. 설정 → 결제 알림 자동 기록에 쓰는 법이 있어요',
    },
    { status: 405 },
  )
