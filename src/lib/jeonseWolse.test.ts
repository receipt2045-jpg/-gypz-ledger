import { describe, expect, it } from 'vitest'
import {
  DEFAULT_JEONSE,
  computeJeonse,
  guaranteeRate,
  rentCredit,
  simpleBreakEven,
  type JeonseInput,
} from './jeonseWolse'

const calc = (patch: Partial<JeonseInput> = {}) => computeJeonse({ ...DEFAULT_JEONSE, ...patch })

describe('전세 vs 월세', () => {
  it('툰 숫자와 같다 — 차액 2억 5천 × 4.5% ÷ 12 = 93만 7,500원(약 94만)', () => {
    const r = calc()
    expect(r.gap).toBe(250_000_000)
    expect(r.breakEven).toBeCloseTo(937_500)
    expect(calc({ rent: 800_000 }).winner).toBe('rent')
    expect(calc({ rent: 1_100_000 }).winner).toBe('jeonse')
    expect(calc({ rent: 940_000 }).winner).toBe('same')
    // 툰 3장: 대출 2억 × 4.5% = 한 달 75만 원
    expect(r.loanInterest).toBeCloseTo(750_000)
  })

  it('표: 1억 4% 33만, 3억 5% 125만', () => {
    expect(simpleBreakEven(100_000_000, 4)).toBeCloseTo(333_333, 0)
    expect(simpleBreakEven(300_000_000, 5)).toBeCloseTo(1_250_000)
  })

  it('내 돈 금리를 따로 넣으면 내 돈 몫만 바뀐다', () => {
    const r = calc({ ownRate: 3 })
    expect(r.ownPart).toBe(50_000_000)
    expect(r.ownInterest).toBeCloseTo(125_000)
    expect(r.breakEven).toBeCloseTo(875_000)
  })

  it('대출이 차액보다 많으면 차액까지만 견준다', () => {
    const r = calc({ loan: 300_000_000 })
    expect(r.loanPart).toBe(250_000_000)
    expect(r.ownPart).toBe(0)
  })

  it('보증료율은 HUG 표 — 구간 끝 금액은 아래 구간', () => {
    expect(guaranteeRate(100_000_000, 'apt', '70')).toBe(0.097)
    expect(guaranteeRate(300_000_000, 'apt', '80')).toBe(0.131)
    expect(guaranteeRate(500_000_001, 'etc', 'over')).toBe(0.211)
    // 3억 × 0.131% = 1년 39만 3천 원
    expect(calc({ guarantee: 'apt' }).guaranteeFee * 12).toBeCloseTo(393_000)
  })

  it('월세 세액공제는 연 1,400만까지, 연봉 8천 넘으면 없다', () => {
    expect(rentCredit(800_000, 'u55') * 12).toBeCloseTo(1_632_000)
    expect(rentCredit(2_000_000, 'u55') * 12).toBeCloseTo(2_380_000)
    expect(rentCredit(800_000, 'o80')).toBe(0)
  })

  it('전세대출 공제: 이자 900만의 40%에 세율 15% = 54만', () => {
    expect(calc({ pay: 'u55' }).loanTax * 12).toBeCloseTo(540_000)
    // 이자가 커도 400만까지만
    expect(calc({ pay: 'u55', jeonse: 6e8, loan: 5e8 }).loanTax * 12).toBeCloseTo(600_000)
  })

  it('손익분기 월세를 그대로 넣으면 양쪽이 똑같다 (공제 한도 안팎 모두)', () => {
    for (const pay of ['none', 'u55', 'u80', 'o80'] as const)
      for (const jeonse of [2e8, 3e8, 7e8]) {
        const v = { pay, jeonse, guarantee: 'etc' as const, ownRate: 3 }
        expect(calc({ ...v, rent: calc(v).breakEven }).diff).toBeCloseTo(0, 3)
      }
  })

  it('보증금이 전세금보다 크거나 0원이어도 이상한 숫자가 안 나온다', () => {
    expect(calc({ deposit: 400_000_000 }).breakEven).toBe(0)
    const zero = calc({ jeonse: 0, deposit: 0, rent: 0, rate: 0, loan: 0 })
    expect(Object.values(zero).some((x) => Number.isNaN(x))).toBe(false)
  })
})
