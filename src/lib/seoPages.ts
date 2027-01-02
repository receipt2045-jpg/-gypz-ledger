// 검색엔진에 알려 주는 것들 (2027-01-02 검색 개선) — vite.config.ts가 배포할 때만 쓴다.
// 앱 화면 코드는 부르지 않는다.
const SITE = 'https://moabuli.com'

/** 주소는 모두 끝에 / — Cloudflare가 /gold를 /gold/로 넘기므로, 알려 준 주소와 최종 주소를 같게 한다 */
export const pageUrl = (dir: string) => (dir ? `${SITE}/${dir.replace(/\/+$/, '')}/` : `${SITE}/`)

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** 사이트맵. date는 칼럼처럼 쓴 날이 분명한 것만 */
export function sitemapXml(pages: { dir: string; date?: string }[]): string {
  const rows = pages.map(
    ({ dir, date }) =>
      `  <url><loc>${esc(pageUrl(dir))}</loc>${date ? `<lastmod>${date}</lastmod>` : ''}</url>`,
  )
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join('\n')}\n</urlset>\n`
}

export interface ColumnSeo {
  id: number
  title: string
  desc: string
  date: string
  board: string
  writer: string
  image: string
  faq?: { q: string; a: string }[]
}

/** 칼럼 한 편의 글쓴이·날짜·질문을 검색엔진이 읽는 모양(JSON-LD)으로 */
export function columnJsonLd(c: ColumnSeo): string {
  const url = pageUrl(`column/${c.id}`)
  const graph: object[] = [
    {
      '@type': 'BlogPosting',
      headline: c.title,
      description: c.desc,
      datePublished: `${c.date}T07:00:00+09:00`,
      image: c.image,
      articleSection: c.board,
      inLanguage: 'ko-KR',
      mainEntityOfPage: url,
      author: { '@type': 'Person', name: c.writer, url: pageUrl('column') },
      publisher: {
        '@type': 'Organization',
        name: '모아불리',
        url: pageUrl(''),
        logo: { '@type': 'ImageObject', url: `${SITE}/icons/icon-192.png` },
      },
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: '모아불리 칼럼', item: pageUrl('column') },
        { '@type': 'ListItem', position: 2, name: c.title, item: url },
      ],
    },
  ]
  if (c.faq?.length)
    graph.push({
      '@type': 'FAQPage',
      mainEntity: c.faq.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    })
  const json = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph })
  return `<script type="application/ld+json">${json.replace(/</g, '\\u003c')}</script>`
}
