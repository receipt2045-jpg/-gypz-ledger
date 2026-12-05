import { describe, expect, it } from 'vitest'
import { excludedIn, scalePrice, scaleQty } from './mealScale'

describe('식단 달력 우리집 기준 (2026-12-06)', () => {
  it('2.5인분 그대로면 원고 글자 그대로', () => {
    expect(scaleQty('2토막(300g)', 1)).toBe('2토막(300g)')
  })
  it('g은 10g 단위, 개수는 0.5 단위, 1보다 작으면 흔한 분수', () => {
    expect(scaleQty('350g', 1.6)).toBe('560g')
    expect(scaleQty('2토막(300g)', 1.5)).toBe('3토막(450g)')
    expect(scaleQty('1/4통', 2)).toBe('1/2통')
    expect(scaleQty('1개(1.8kg)', 0.6)).toBe('2/3개(1.1kg)')
    expect(scaleQty('1단', 1.4)).toBe('1.5단')
    expect(scaleQty('배추 250g, 두부 1/3모, 된장 1.5큰술', 0.8)).toBe(
      '배추 200g, 두부 1/4모, 된장 1큰술',
    )
  })
  it('값은 백 원 단위', () => {
    expect(scalePrice(8300, 1.6)).toBe(13300)
    expect(scalePrice(8300, 1)).toBe(8300)
  })
  it('못 먹는 재료는 다른 이름도 찾는다 — 달걀↔계란', () => {
    expect(excludedIn('소고기 뭇국 · 계란찜', ['달걀'])).toEqual(['달걀'])
    expect(excludedIn('배추된장국', ['새우', '달걀'])).toEqual([])
  })
})
