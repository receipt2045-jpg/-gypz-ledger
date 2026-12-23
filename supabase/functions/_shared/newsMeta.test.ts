import { describe, expect, it, vi } from 'vitest'
import { fetchNewsMeta, fetchNewsMetaAll, newsUrls, parseNewsMeta } from './newsMeta'

const page = '<meta property="og:image" content="https://i.net/a.jpg?a=1&amp;b=2"><meta name="twitter:creator" content="뉴스1">'
const U = 'https://n.news.naver.com/mnews/article/421/1'

describe('기사 사진·언론사 받기', () => {
  it('주소는 겹치지 않게 앞 글부터', () => {
    expect(newsUrls([`가\n${U}\n나`, `${U}\nhttps://b.com/2`, '주소 없음'])).toEqual([U, 'https://b.com/2'])
  })

  it('사진 없는 기사는 언론사만, 기사 화면이 아니면 null', () => {
    expect(parseNewsMeta(U, page)).toEqual({ url: U, image: 'https://i.net/a.jpg?a=1&b=2', press: '뉴스1' })
    const noPhoto = page.replace('i.net/a.jpg', 'ssl.pstatic.net/static.news/image/news/ogtag/x.png')
    expect(parseNewsMeta(U, noPhoto)).toEqual({ url: U, image: null, press: '뉴스1' })
    expect(parseNewsMeta(U, '<html>잠시 후 다시</html>')).toBeNull()
  })

  it('끊기거나 막히면 다시 열어 받는다', async () => {
    const get = vi.fn()
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValueOnce(new Response(page))
    expect((await fetchNewsMeta(U, { get, waitMs: 0 }))?.press).toBe('뉴스1')
    expect(get).toHaveBeenCalledTimes(3)
  })

  it('끝내 못 연 기사만 빠지고 나머지는 남는다', async () => {
    const get = vi.fn(async (u: unknown) => new Response(page, { status: String(u).endsWith('bad') ? 500 : 200 }))
    const rows = await fetchNewsMetaAll(['a', 'bad', 'c', 'd'], { get: get as typeof fetch, waitMs: 0 })
    expect(rows.map((r) => r.url)).toEqual(['a', 'c', 'd'])
  })
})
