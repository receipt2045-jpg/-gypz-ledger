import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { COLUMNS, type ColumnBody } from './columns'
import { QNA_FAQ } from './qnaFaq'
import { columnJsonLd, pageUrl, sitemapXml } from './seoPages'

/** 검색 개선 (2027-01-02) */
const body = (id: number): ColumnBody =>
  JSON.parse(readFileSync(join(process.cwd(), 'public/columns', `${id}.json`), 'utf-8'))
const VITE = readFileSync('vite.config.ts', 'utf-8')

describe('칼럼 검색 정보', () => {
  const all = COLUMNS.map((c) => body(c.id))

  it('검색 제목은 서로 겹치지 않고, 잘리지 않을 길이다', () => {
    const titles = all.flatMap((b) => (b.seo ? [b.seo.title] : []))
    expect(titles.length).toBeGreaterThanOrEqual(82)
    expect(new Set(titles).size).toBe(titles.length)
    for (const b of all) {
      if (!b.seo) continue
      expect(b.seo.title.length, `${b.id} 제목`).toBeLessThanOrEqual(45)
      expect(b.seo.desc.length, `${b.id} 설명`).toBeLessThanOrEqual(110)
    }
  })

  it('이어서 읽기는 있는 글·있는 페이지로만, 자기 자신 말고', () => {
    const app = readFileSync('src/App.tsx', 'utf-8') + readFileSync('src/AppMain.tsx', 'utf-8')
    for (const b of all)
      for (const r of b.related ?? []) {
        expect(r.to, `${b.id}`).toMatch(/^\/(.*\/)?$/)
        const id = /^\/column\/(\d+)\/$/.exec(r.to)?.[1]
        if (id) {
          expect(Number(id)).not.toBe(b.id)
          expect(COLUMNS.some((c) => c.id === Number(id)), `${b.id} → ${id}`).toBe(true)
          continue
        }
        const path = r.to.length > 1 ? r.to.slice(0, -1) : '/'
        expect(
          app.includes(`path="${path}"`) || existsSync(join('public', path, 'index.html')),
          `${b.id} → ${r.to}`,
        ).toBe(true)
      }
  })

  it('질문·답에 독자가 모르는 글 번호를 적지 않는다', () => {
    for (const b of all)
      for (const f of b.faq ?? []) expect(f.q + f.a, `${b.id}`).not.toMatch(/\d{4,6}번/)
  })

  it('모아불리에 있는 칼럼은 카페로 내보내지 않는다 (링크 칸만, 원고 문장은 그대로)', () => {
    const out = readdirSync('public/columns').filter(
      (f) => f.endsWith('.json') && readFileSync(`public/columns/${f}`, 'utf-8').includes('"url":"https://cafe.naver.com/selfweddingprep/'),
    )
    expect(out).toEqual([])
  })

  it('묻고 답하기의 자주 묻는 것은 그 칼럼에 답이 있다', () => {
    for (const g of QNA_FAQ)
      for (const i of g.items) {
        const id = Number(/\/column\/(\d+)\//.exec(i.to)![1])
        expect(body(id).faq?.map((f) => f.q), i.q).toContain(i.q)
      }
  })
})

describe('검색엔진에 알려 주는 것', () => {
  it('주소는 끝에 / — 넘어가지 않는 최종 주소', () => {
    expect(pageUrl('')).toBe('https://moabuli.com/')
    expect(pageUrl('column/100003')).toBe('https://moabuli.com/column/100003/')
    expect(sitemapXml([{ dir: 'gold' }, { dir: 'column/1', date: '2026-12-01' }])).toContain(
      '<url><loc>https://moabuli.com/column/1/</loc><lastmod>2026-12-01</lastmod></url>',
    )
  })

  it('글 정보에 태그가 섞여도 페이지가 깨지지 않는다', () => {
    const out = columnJsonLd({
      id: 1, title: '</script><b>', desc: 'd', date: '2026-12-01', board: '주식', writer: '머니그랩', image: 'i',
      faq: [{ q: 'q', a: 'a' }],
    })
    expect(out.match(/<\/script>/g)).toHaveLength(1)
    const json = JSON.parse(out.replace(/^<script[^>]*>|<\/script>$/g, ''))
    expect(json['@graph'].map((x: { '@type': string }) => x['@type'])).toEqual(['BlogPosting', 'BreadcrumbList', 'FAQPage'])
  })

  it('로그인 없이 열리는 자료는 저마다 제목이 있다 — 홈의 복사본으로 보이지 않게', () => {
    for (const p of ['leave', 'gift-guide', 'child-benefit', 'qna', 'calc/home-loan', 'year-end-tax', 'consult', 'story'])
      expect(VITE).toContain(`dir: '${p}'`)
  })
})

it('칼럼 그림은 referrerPolicy를 src보다 먼저 적는다 — 순서가 바뀌면 느린 폰에서 네이버 그림이 깨진다', () => {
  const img = /<img[\s\S]*?\/>/.exec(readFileSync('src/pages/Column.tsx', 'utf-8'))![0]
  expect(img.indexOf('referrerPolicy="no-referrer"')).toBeGreaterThan(0)
  expect(img.indexOf('referrerPolicy="no-referrer"')).toBeLessThan(img.indexOf('src={'))
})
