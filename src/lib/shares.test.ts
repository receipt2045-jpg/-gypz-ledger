import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SHARES, isNewShare, otherShares, sharesByDate } from './shares'

describe('결영이네 자료 나눔 (2026-10-24)', () => {
  it('최신순, 주소는 겹치지 않는다', () => {
    const dates = sharesByDate().map((s) => s.date)
    expect([...dates].sort().reverse()).toEqual(dates)
    expect(new Set(SHARES.map((s) => s.path)).size).toBe(SHARES.length)
  })

  it('다른 자료: 지금 보는 건 빼고, 같은 분류가 먼저', () => {
    const others = otherShares('/calc/home-cost')
    expect(others.map((s) => s.path)).not.toContain('/calc/home-cost')
    expect(others[0].category).toBe('내집마련')
  })

  it('링크로 들어와 주소 끝에 /가 붙어도(#/gold/) 지금 보는 자료는 뺀다', () => {
    expect(otherShares('/gold/').map((s) => s.path)).not.toContain('/gold')
  })

  it('레시피 한 가지를 볼 때도 집밥 레시피 자료는 뺀다', () => {
    expect(otherShares('/recipes/kimchi-jjigae').map((s) => s.path)).not.toContain('/recipes')
  })

  it('목록에 없는 페이지(다른 계산기)에선 최신순 그대로', () => {
    expect(otherShares('/calc/retire', 2)).toEqual(sharesByDate().slice(0, 2))
  })

  it('올린 지 2주 안이면 NEW', () => {
    const gold = SHARES.find((s) => s.slug === 'gold')!
    expect(isNewShare(gold, new Date('2026-10-30'))).toBe(true)
    expect(isNewShare(gold, new Date('2026-11-10'))).toBe(false)
  })
})

describe('링크 미리보기 (2027-01-02)', () => {
  const config = readFileSync('vite.config.ts', 'utf-8')
  // 칼럼은 vite.config.ts가 columns.json에서 저절로 만든다
  const pages = SHARES.filter((s) => !s.path.startsWith('/column/'))

  it.each(pages.map((s) => s.path))('%s — 카톡에 앱 기본 카드가 아니라 자료 제목과 그림이 뜬다', (path) => {
    const page = config.split("dir: '").find((p) => p.startsWith(`${path.slice(1)}'`))
    expect(page, 'vite.config.ts OG_PAGES에 넣어 주세요').toBeTruthy()
    const file = /moabuli\.com\/(og-[a-z-]+\.png)/.exec(page!)?.[1]
    expect(existsSync(`public/${file}`)).toBe(true)
  })
})
