// Cloudflare Pages 함수 — moabuli.com/news/<글 번호> (2026-12-01)
// 카톡은 링크 화면의 글이 아니라 og 태그만 읽는다. 그날 글을 DB에서 읽어
// 미리보기 제목을 "11월 30일 (월) 국내 주식 마감 시황", 설명을 한 줄 정리로 바꿔 내보낸다.
// 화면은 그대로 앱(news/index.html)이 뜨고, 앱이 /#/news/<글 번호>로 옮긴다.
// 글을 못 읽으면 바꾸지 않은 오늘의 경제 카드 그대로.
import { newsOg, newsOgImage, newsShareUrl, rewriteNewsHtml, type NewsOgPost } from '../../src/lib/newsOg'
import { SUPABASE_KEY, SUPABASE_URL } from '../_lib/supabase'

interface Env {
  ASSETS: { fetch: (input: Request | string | URL) => Promise<Response> }
}

interface Ctx {
  request: Request
  params: { id?: string | string[] }
  env: Env
}

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const onRequestGet = async ({ request, params, env }: Ctx): Promise<Response> => {
  const page = await env.ASSETS.fetch(new URL('/news/', request.url))
  const id = String(Array.isArray(params.id) ? params.id[0] : (params.id ?? ''))
  if (!ID.test(id) || !page.ok) return page
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/posts?id=eq.${id}&select=title,body,post_date&limit=1`,
      { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` } },
    )
    if (!res.ok) return page
    const [post] = (await res.json()) as NewsOgPost[]
    if (!post) return page
    const html = rewriteNewsHtml(
      await page.text(),
      newsOg(post),
      newsShareUrl(id, post), // og:url도 번호까지 — 고친 글은 카톡이 새로 읽게
      `${post.post_date}T07:00:00+09:00`,
      newsOgImage(id, post),
    )
    const headers = new Headers(page.headers)
    headers.set('content-type', 'text/html; charset=utf-8')
    headers.delete('content-length')
    headers.set('cache-control', 'public, max-age=300')
    return new Response(html, { status: 200, headers })
  } catch {
    // page 본문을 이미 읽었을 수 있어서 새로 받는다
    return env.ASSETS.fetch(new URL('/news/', request.url))
  }
}
