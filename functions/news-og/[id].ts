// Cloudflare Pages 함수 — moabuli.com/news-og/<글 번호>.png (2026-12-01)
// 카톡 링크 미리보기 그림. 서버 함수(news-card?size=og)가 그린 가로판을 받아 내주고,
// Cloudflare에 하루 저장해 둔다 — 그림 함수가 자다 깨면 몇 초 걸려서 카톡이 기다리다 포기할 수 있다.
// 그림을 못 받으면 공용 그림(og-news.png)으로 보낸다.
import { SUPABASE_URL } from '../_lib/supabase'

interface Ctx {
  request: Request
  params: { id?: string | string[] }
  waitUntil: (p: Promise<unknown>) => void
}

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const onRequestGet = async ({ request, params, waitUntil }: Ctx): Promise<Response> => {
  const fallback = () => Response.redirect(new URL('/og-news.png?v=2', request.url).toString(), 302)
  const raw = String(Array.isArray(params.id) ? params.id[0] : (params.id ?? ''))
  const id = raw.replace(/\.png$/i, '')
  if (!ID.test(id)) return fallback()

  const cache = (caches as unknown as { default: Cache }).default
  const hit = await cache.match(request)
  if (hit) return hit

  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/news-card?id=${id}&size=og`)
    if (!res.ok) return fallback()
    const out = new Response(await res.arrayBuffer(), {
      headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' },
    })
    waitUntil(cache.put(request, out.clone()))
    return out
  } catch {
    return fallback()
  }
}
