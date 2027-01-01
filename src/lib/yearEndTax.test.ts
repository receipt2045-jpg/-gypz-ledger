import { describe, expect, it } from 'vitest'
import {
  cardDeductionLimit,
  cardThreshold,
  estimatedTaxBase,
  laborIncomeDeduction,
  marginalRate,
  taxSavedBy,
  medicalThreshold,
  recommendCard,
  statusOf,
  socialInsurance,
  yearEndYear,
} from './yearEndTax'

describe('문턱·한도', () => {
  it('카드 공제는 총급여의 25%부터', () => {
    expect(cardThreshold(40_000_000)).toBe(10_000_000)
  })
  it('의료비 공제는 총급여의 3%부터', () => {
    expect(medicalThreshold(40_000_000)).toBe(1_200_000)
  })
  it('공제 한도는 7천만원 이하 300만, 초과 250만', () => {
    expect(cardDeductionLimit(70_000_000)).toBe(3_000_000)
    expect(cardDeductionLimit(70_000_001)).toBe(2_500_000)
  })
})

describe('근로소득공제·세율', () => {
  it('구간별 근로소득공제', () => {
    expect(laborIncomeDeduction(4_000_000)).toBe(2_800_000) // 70%
    expect(laborIncomeDeduction(40_000_000)).toBe(11_250_000) // 750만 + 25백만×15%
  })
  it('총급여가 오르면 한계세율도 오르거나 같다', () => {
    const rates = [20_000_000, 40_000_000, 60_000_000, 90_000_000, 150_000_000].map((g) =>
      marginalRate(estimatedTaxBase(g)),
    )
    for (let i = 1; i < rates.length; i++) expect(rates[i]).toBeGreaterThanOrEqual(rates[i - 1])
  })
  it('과세표준은 음수가 되지 않는다', () => {
    expect(estimatedTaxBase(1_000_000)).toBe(0)
  })
})

describe('statusOf', () => {
  it('문턱을 못 넘으면 남은 금액을 알려준다', () => {
    const s = statusOf({ gross: 40_000_000, spent: 6_000_000 })
    expect(s.cleared).toBe(false)
    expect(s.remaining).toBe(4_000_000)
    expect(s.estimatedDeduction).toBe(0)
  })
  it('문턱을 넘으면 초과분의 15%가 대략 공제액', () => {
    const s = statusOf({ gross: 40_000_000, spent: 12_000_000 })
    expect(s.cleared).toBe(true)
    expect(s.remaining).toBe(0)
    expect(s.estimatedDeduction).toBe(300_000) // 200만 × 15%
  })
  it('공제액은 한도를 넘지 않는다', () => {
    const s = statusOf({ gross: 40_000_000, spent: 40_000_000 })
    expect(s.estimatedDeduction).toBe(3_000_000)
    expect(s.limitReached).toBe(true)
  })
})

describe('recommendCard — 누구 카드를 쓸까', () => {
  it('둘 다 문턱 전이면 문턱이 가까운 쪽 (보통 소득 적은 쪽)', () => {
    const r = recommendCard(
      { gross: 60_000_000, spent: 0 }, // 문턱 1,500만
      { gross: 30_000_000, spent: 0 }, // 문턱 750만
    )
    expect(r.winner).toBe(2)
    expect(r.reason).toContain('문턱까지 남은 금액')
  })

  it('한 명만 문턱을 넘었으면 넘은 쪽', () => {
    const r = recommendCard(
      { gross: 60_000_000, spent: 20_000_000 }, // 넘음
      { gross: 30_000_000, spent: 1_000_000 }, // 못 넘음
    )
    expect(r.winner).toBe(1)
  })

  it('둘 다 넘었으면 같은 돈에 세금이 더 많이 주는 쪽 (보통 세율 높은 쪽)', () => {
    const r = recommendCard(
      { gross: 90_000_000, spent: 30_000_000 },
      { gross: 30_000_000, spent: 10_000_000 },
    )
    expect(r.winner).toBe(1)
    expect(r.reason).toContain('세금이 더 많이 줄어요')
  })

  it('한도를 채운 쪽은 후보에서 빠진다', () => {
    const r = recommendCard(
      { gross: 90_000_000, spent: 90_000_000 }, // 한도 소진
      { gross: 30_000_000, spent: 10_000_000 },
    )
    expect(r.winner).toBe(2)
    expect(r.reason).toContain('한도')
  })

  it('둘 다 한도를 채우면 더 쓸 이유가 없다고 알려준다', () => {
    const r = recommendCard(
      { gross: 90_000_000, spent: 90_000_000 },
      { gross: 80_000_000, spent: 80_000_000 },
    )
    expect(r.winner).toBe('none')
  })

  it('조건이 같으면 어느 쪽이든', () => {
    const r = recommendCard({ gross: 40_000_000, spent: 0 }, { gross: 40_000_000, spent: 0 })
    expect(r.winner).toBe('either')
  })

  it('소득이 같고 둘 다 넘었으면 어느 쪽이든', () => {
    const r = recommendCard(
      { gross: 40_000_000, spent: 15_000_000 },
      { gross: 40_000_000, spent: 15_000_000 },
    )
    expect(r.winner).toBe('either')
  })

  it('연봉을 아직 안 넣었으면(0) 문턱도 0이라 넘은 것으로 보지 않는다', () => {
    const s = statusOf({ gross: 0, spent: 0 })
    expect(s.cleared).toBe(false)
  })
})

describe('2026-12-01 점검', () => {
  it('총급여 6,600만은 4대보험료를 빼면 세율 15% (예전엔 24%로 나왔다)', () => {
    expect(marginalRate(estimatedTaxBase(66_000_000))).toBe(0.15)
  })

  it('자녀 공제 한도 — 7천만 이하 1명당 +50만, 초과 1명당 +25만, 최대 2명', () => {
    expect(cardDeductionLimit(60_000_000, 0)).toBe(3_000_000)
    expect(cardDeductionLimit(60_000_000, 1)).toBe(3_500_000)
    expect(cardDeductionLimit(60_000_000, 3)).toBe(4_000_000)
    expect(cardDeductionLimit(80_000_000, 2)).toBe(3_000_000)
  })

  it('줄어드는 세금 — 근로소득세액공제 한도에 걸린 쪽은 공제액 × 세율 × 1.1', () => {
    const s = statusOf({ gross: 60_000_000, spent: 18_000_000 })
    expect(s.estimatedDeduction).toBe(450_000)
    expect(s.taxSaved).toBeCloseTo(450_000 * 0.15 * 1.1, -2)
  })

  it('연봉 낮은 쪽은 근로소득세액공제가 같이 줄어 덜 줄어든다 (툰 예시 12-14)', () => {
    // 연봉 3천, 생활비 1,600만 원을 다 쓰면 공제 127만 5천 → 실제 약 9만 5천 원 (21만 원 아님)
    const wife = statusOf({ gross: 30_000_000, spent: 16_000_000 })
    expect(wife.estimatedDeduction).toBe(1_275_000)
    expect(wife.taxSaved).toBeGreaterThan(85_000)
    expect(wife.taxSaved).toBeLessThan(105_000)
    // 반반이면 공제 7만 5천 → 약 5천 원
    const half = statusOf({ gross: 30_000_000, spent: 8_000_000 })
    expect(half.taxSaved).toBeLessThan(10_000)
    // 연봉 5천이 1,600만 원을 쓰면 공제 52만 5천 → 약 8만 7천 원
    const husband = statusOf({ gross: 50_000_000, spent: 16_000_000 })
    expect(husband.taxSaved).toBeGreaterThan(80_000)
    expect(husband.taxSaved).toBeLessThan(95_000)
  })

  it('낼 세금이 없으면 줄어드는 세금도 0', () => {
    expect(taxSavedBy(12_000_000, 1_000_000)).toBe(0)
  })
})

describe('2027-01-02 점검 — 1·2월은 지난해에 쓴 돈', () => {
  it('2월까지는 지난해, 3월부터 올해', () => {
    expect(yearEndYear(new Date(2027, 0, 2))).toBe(2026)
    expect(yearEndYear(new Date(2027, 1, 28))).toBe(2026)
    expect(yearEndYear(new Date(2027, 2, 1))).toBe(2027)
    expect(yearEndYear(new Date(2027, 11, 31))).toBe(2027)
  })

  it('4대보험료는 쓴 해의 요율로', () => {
    // 5,000만: 2026 = 237.5만 + 179.75만 + 23.6만 + 45만, 2027 = 250만 + 179.75만 + 25.0만 + 50만
    expect(socialInsurance(50_000_000, 2026)).toBe(4_858_692)
    expect(socialInsurance(50_000_000, 2027)).toBe(5_047_353)
  })
})
