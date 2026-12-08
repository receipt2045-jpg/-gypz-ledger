/**
 * 오늘의 경제 글 하나의 카톡 미리보기 (2026-12-01 결영: "오늘 날짜랑 제목, 가장 중요한 한 문장 넣어주면").
 * 글은 매일 DB에 쌓여서 빌드 때 미리 못 만든다 — Cloudflare 함수(functions/news/[id].ts)가
 * 링크를 열 때 글을 읽어 이걸로 og 태그를 바꾼다. 앱(supabase 클라이언트)을 끌어오지 않게 순수 함수만.
 */

export interface NewsOgPost {
  title: string
  body: string
  /** YYYY-MM-DD */
  post_date: string
}

const WEEK = '일월화수목금토'

/** "11월 30일 (월)" */
export function newsDay(d: string): string {
  const [y, m, day] = d.split('-').map(Number)
  return `${m}월 ${day}일 (${WEEK[new Date(y, m - 1, day).getDay()]})`
}

/**
 * 가장 중요한 한 문장 — 🔰 다음 문단(증시: 한 줄 정리, 뉴스: 오늘 딱 하나만 읽는다면).
 * 카톡에서 끊어 쓴 줄은 잇고, "부동산 1번 뉴스," 앞머리는 뗀다. 🔰가 없으면 본문 첫 문장.
 */
export function keySentence(body: string): string {
  const lines = body
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
  const mark = lines.findIndex((l) => l.startsWith('🔰'))
  const para: string[] = []
  if (mark >= 0) {
    for (const l of lines.slice(mark + 1)) {
      if (l) para.push(l)
      else if (para.length) break
    }
  }
  let text = (para.length ? para : lines.filter((l) => l && !/^https?:\/\//.test(l)).slice(0, 2))
    .join(' ')
    .replace(/\s*https?:\/\/\S+/g, '')
    .replace(/^[■·-]\s*/, '')
    .trim()
  text = text.replace(/^\S+\s*\d+\s*번\s*뉴스\s*[,.]?\s*/, '') || text
  return text.length > 110 ? `${text.slice(0, 108).replace(/\s+\S*$/, '')}…` : text
}

export function newsOg(post: NewsOgPost): { title: string; description: string } {
  return {
    title: `${newsDay(post.post_date)} ${post.title}`,
    description: keySentence(post.body) || '모아불리가 매일 정리하는 경제 뉴스와 증시예요.',
  }
}

/**
 * 글 하나의 미리보기 그림 주소 (2026-12-01 결영: "미리보기 자체를 캡처본으로").
 * functions/news-og/[id].ts 가 그림을 내준다. 글을 고치면 끝 번호가 바뀌어 카톡이 새 그림을 받는다.
 */
export function newsOgImage(id: string, post: NewsOgPost): string {
  return `https://moabuli.com/news-og/${id}.png?v=${newsVersion(post)}`
}

/** 글 내용이 바뀌면 달라지는 짧은 번호 */
export function newsVersion(post: Pick<NewsOgPost, 'title' | 'body'>): string {
  let hash = 0
  for (const ch of `${post.title}\n${post.body}`) hash = (hash * 31 + ch.codePointAt(0)!) >>> 0
  return hash.toString(36)
}

/**
 * 공유할 글 주소 (2026-12-08 결영: "번호 붙여 줘").
 * 카톡은 한 번 본 링크의 미리보기를 기억한다 — 글을 고치면 끝 번호가 바뀌어 새 미리보기를 읽는다.
 */
export function newsShareUrl(id: string, post: Pick<NewsOgPost, 'title' | 'body'>): string {
  return `https://moabuli.com/news/${id}?v=${newsVersion(post)}`
}

const escAttr = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** news/index.html 의 og 태그를 글 하나로 바꾼다 (태그가 없으면 그대로) */
export function rewriteNewsHtml(
  html: string,
  og: { title: string; description: string },
  url: string,
  published?: string,
  /** 그날 글의 가로판 그림 주소 — 없으면 공용 그림 그대로 */
  image?: string,
): string {
  const t = escAttr(og.title)
  const d = escAttr(og.description)
  const set = (attr: string, key: string, value: string) => {
    html = html.replace(
      new RegExp(`(<meta ${attr}="${key}" content=")[^"]*(")`),
      (_m, a: string, b: string) => `${a}${value}${b}`,
    )
  }
  set('property', 'og:title', t)
  set('name', 'twitter:title', t)
  set('property', 'og:description', d)
  set('name', 'description', d)
  set('name', 'twitter:description', d)
  set('property', 'og:url', escAttr(url))
  if (image) {
    set('property', 'og:image', escAttr(image))
    set('name', 'twitter:image', escAttr(image))
  }
  if (published) {
    set('property', 'og:type', 'article')
    html = html.replace(
      /(<meta property="og:type" content="article" \/>)/,
      (m) => `${m}\n    <meta property="article:published_time" content="${escAttr(published)}" />`,
    )
  }
  html = html.replace(
    /(<link rel="canonical" href=")[^"]*(")/,
    (_m, a: string, b: string) => `${a}${escAttr(url)}${b}`,
  )
  return html.replace(/<title>[^<]*<\/title>/, () => `<title>${t}</title>`)
}
