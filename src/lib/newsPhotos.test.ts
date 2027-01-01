import { afterEach, describe, expect, it, vi } from 'vitest'
import { Capacitor } from '@capacitor/core'
import { fetchNewsMeta } from './posts'

const URL = 'https://n.news.naver.com/mnews/article/001/0016352281'
vi.mock('./supabase', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        limit: () =>
          Promise.resolve({
            data: [{ url: URL, image: 'https://imgnews.pstatic.net/a.jpg?type=w800', press: '뉴스1' }],
            error: null,
          }),
      }),
    }),
  },
}))

afterEach(() => vi.restoreAllMocks())

describe('기사 사진 — 아이폰 앱에서만 뺀다', () => {
  it('아이폰 앱: 사진은 없고 언론사 이름은 남는다', async () => {
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('ios')
    expect((await fetchNewsMeta())[URL]).toEqual({ image: null, press: '뉴스1' })
  })

  it.each(['web', 'android'])('%s: 사진이 그대로 나온다', async (platform) => {
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue(platform)
    expect((await fetchNewsMeta())[URL].image).toContain('imgnews.pstatic.net')
  })
})
