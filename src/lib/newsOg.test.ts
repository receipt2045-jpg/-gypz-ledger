import { afterEach, describe, expect, it, vi } from 'vitest'
import { keySentence, newsDay, newsOg, newsOgImage, rewriteNewsHtml } from './newsOg'

describe('글 하나의 미리보기 그림 (2026-12-01 결영: 미리보기 자체를 캡처본으로)', () => {
  const post = { title: '미국 증시 마감 정리', body: '🔰 한 줄 정리\n올랐어요.', post_date: '2026-12-01' }
  const html =
    '<meta property="og:image" content="https://moabuli.com/og-news.png?v=2" />\n' +
    '<meta name="twitter:image" content="https://moabuli.com/og-news.png?v=2" />'
  it('그림 주소는 글 번호로, 글을 고치면 끝 번호가 바뀐다', () => {
    const a = newsOgImage('abc', post)
    expect(a).toMatch(/^https:\/\/moabuli\.com\/news-og\/abc\.png\?v=[0-9a-z]+$/)
    expect(newsOgImage('abc', { ...post, body: `${post.body} 고침` })).not.toBe(a)
  })
  it('og:image·twitter:image를 그날 그림으로 바꾸고, 안 주면 공용 그림 그대로', () => {
    const og = { title: 't', description: 'd' }
    const out = rewriteNewsHtml(html, og, 'https://moabuli.com/news/abc', undefined, newsOgImage('abc', post))
    expect(out.match(/news-og\/abc\.png/g)).toHaveLength(2)
    expect(rewriteNewsHtml(html, og, 'https://moabuli.com/news/abc')).toContain('og-news.png?v=2')
  })
})
import { onRequestGet } from '../../functions/news/[id]'

const MARKET = {
  title: '국내 주식 마감 시황',
  post_date: '2026-11-30',
  body: '🔰 한 줄 정리\n외국인이 하루에 2조 9천억 원어치를 순매수했어요.\n코스피는 6.21% 오른 5,221로 마감했습니다.\n\n💌왜?\n오늘 아침…',
}
const NEWS = {
  title: '오늘의 경제 뉴스',
  post_date: '2026-11-30',
  body: '🔰 오늘 딱 하나만 읽는다면\n부동산 1번 뉴스, 올해 전월세 계약 10건 중 7건이 월세일 만큼 월세가 대세가 됐어요.\n\n■ 주식\n1. 제목\nhttps://n.news.naver.com/a/1',
}

const HTML = `<html><head><title>결영이네 오늘의 경제</title>
    <meta name="description" content="톡방에 올린" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="결영이네 오늘의 경제" />
    <meta property="og:description" content="톡방에 올린" />
    <meta property="og:url" content="https://moabuli.com/news" />
    <meta name="twitter:title" content="결영이네 오늘의 경제" />
    <meta name="twitter:description" content="톡방에 올린" />
    <link rel="canonical" href="https://moabuli.com/news" />
</head></html>`

describe('오늘의 경제 글 하나 카톡 미리보기 (2026-12-01 결영: 날짜·제목·가장 중요한 한 문장)', () => {
  it('제목은 날짜 + 글 제목, 설명은 한 줄 정리', () => {
    expect(newsDay('2026-11-30')).toBe('11월 30일 (월)')
    expect(newsOg(MARKET)).toEqual({
      title: '11월 30일 (월) 국내 주식 마감 시황',
      description:
        '외국인이 하루에 2조 9천억 원어치를 순매수했어요. 코스피는 6.21% 오른 5,221로 마감했습니다.',
    })
  })

  it('뉴스 글은 추천 기사 문장 — "부동산 1번 뉴스," 앞머리는 뗀다', () => {
    expect(keySentence(NEWS.body)).toBe(
      '올해 전월세 계약 10건 중 7건이 월세일 만큼 월세가 대세가 됐어요.',
    )
  })

  it('og·트위터·제목 태그를 바꾸고 따옴표는 막는다', () => {
    const out = rewriteNewsHtml(
      HTML,
      { title: '11월 30일 (월) "급등"', description: 'A & B' },
      'https://moabuli.com/news/x',
      '2026-11-30T07:00:00+09:00',
    )
    expect(out).toContain('<meta property="og:title" content="11월 30일 (월) &quot;급등&quot;" />')
    expect(out).toContain('<meta property="og:description" content="A &amp; B" />')
    expect(out).toContain('<meta property="og:url" content="https://moabuli.com/news/x" />')
    expect(out).toContain('<meta property="og:type" content="article" />')
    expect(out).toContain('article:published_time')
    expect(out).toContain('<title>11월 30일 (월) &quot;급등&quot;</title>')
  })
})

describe('Cloudflare 함수 functions/news/[id]', () => {
  afterEach(() => vi.unstubAllGlobals())
  const ID = '9ae6baf5-1f1b-4905-bc9b-9cdfcb48533e'
  const env = { ASSETS: { fetch: vi.fn(async () => new Response(HTML, { status: 200 })) } }

  it('글을 읽어 미리보기를 바꿔 내보낸다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify([MARKET]), { status: 200 })),
    )
    const res = await onRequestGet({
      request: new Request(`https://moabuli.com/news/${ID}`),
      params: { id: ID },
      env,
    })
    const html = await res.text()
    expect(html).toContain('content="11월 30일 (월) 국내 주식 마감 시황"')
    expect(html).toContain('2조 9천억 원어치를 순매수했어요')
  })

  it('글 번호가 이상하거나 글이 없으면 그대로', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('[]', { status: 200 })),
    )
    const bad = await onRequestGet({
      request: new Request('https://moabuli.com/news/abc'),
      params: { id: 'abc' },
      env,
    })
    expect(await bad.text()).toContain('content="결영이네 오늘의 경제"')
    const none = await onRequestGet({
      request: new Request(`https://moabuli.com/news/${ID}`),
      params: { id: ID },
      env,
    })
    expect(await none.text()).toContain('content="결영이네 오늘의 경제"')
  })
})
