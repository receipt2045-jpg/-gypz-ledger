import { describe, expect, it } from 'vitest'
import {
  gaugeStatus,
  homeCatRows,
  periodNumbers,
  periodYms,
  pickHomeCats,
  spendPct,
} from './homeDashboard'
import type { BudgetItem, MonthlyLedger } from '../types'

const item = (
  group: BudgetItem['group'],
  category: string,
  planned: number,
  actual = 0,
  member: 1 | 2 = 1,
): BudgetItem => ({
  id: `${group}-${category}-${member}`,
  member,
  group,
  category,
  planned,
  actual,
})

describe('홈 변동지출 상태 — 79% 안전 · 80% 주의 · 99% 주의 · 100% 초과', () => {
  it.each([
    [79, 'safe'],
    [80, 'warn'],
    [99, 'warn'],
    [100, 'over'],
    [110, 'over'],
  ] as const)('%i%% → %s', (pct, st) => {
    expect(gaugeStatus(pct)).toBe(st)
  })

  it('예산 대비 지출 %는 내림 — 99.6%가 초과로 보이지 않는다', () => {
    expect(spendPct(100_000, 99_600)).toBe(99)
    expect(spendPct(20_000, 22_000)).toBe(110)
  })

  it('예산이 없으면 % 없음', () => {
    expect(spendPct(0, 5_000)).toBeNull()
  })
})

describe('홈에 보여줄 변동지출 고르기', () => {
  const variable = ['식비', '배달', '카페', '육아', '건강', '생활용품', '여행']
  const cats = [
    { category: '식비', planned: 800_000, actual: 185_000 },
    { category: '배달', planned: 120_000, actual: 101_000 },
    { category: '카페', planned: 20_000, actual: 22_000 },
    { category: '육아', planned: 300_000, actual: 0 },
    { category: '건강', planned: 150_000, actual: 0 },
    { category: '생활용품', planned: 130_000, actual: 0 },
    { category: '여행', planned: 0, actual: 50_000 },
  ]

  it('고르기 전엔 예산 큰 5개', () => {
    expect(pickHomeCats(variable, cats)).toEqual(['식비', '육아', '건강', '생활용품', '배달'])
  })

  it('고른 게 있으면 그 순서대로, 지금 목록에 없는 이름은 뺀다', () => {
    expect(pickHomeCats(variable, cats, ['카페', '없어진항목', '식비'])).toEqual(['카페', '식비'])
  })

  it('다 빼 두면 빈 목록(홈 카드 숨김)', () => {
    expect(pickHomeCats(variable, cats, [])).toEqual([])
  })

  it('줄마다 예산·지출·남음·% — 예산 없는 종류는 예산 없음', () => {
    const rows = homeCatRows(['배달', '카페', '여행', '꾸밈'], cats)
    expect(rows[0]).toMatchObject({
      planned: 120_000,
      actual: 101_000,
      left: 19_000,
      pct: 84,
      status: 'warn',
    })
    expect(rows[1]).toMatchObject({ left: -2_000, pct: 110, status: 'over' })
    expect(rows[2]).toMatchObject({ planned: 0, actual: 50_000, pct: null, status: null })
    expect(rows[3]).toMatchObject({ planned: 0, actual: 0, pct: null })
  })
})

describe('홈 기간 숫자', () => {
  it('연간 리포트는 그해 1월부터 보는 달까지', () => {
    expect(periodYms('2026-03', 'year')).toEqual(['2026-01', '2026-02', '2026-03'])
    expect(periodYms('2026-12', 'month')).toEqual(['2026-12'])
  })

  const ledger = (ym: string, items: BudgetItem[], closed = false): MonthlyLedger => ({
    ym,
    items,
    closed,
    settledMembers: [],
  })

  it('수입·지출·저축·투자는 홈 링과 같은 계산, 사람별 수입도 나눈다', () => {
    const l = ledger('2026-12', [
      item('income', '월급', 3_300_000, 0, 1),
      item('income', '월급', 3_100_000, 0, 2),
      item('saving', '적금', 2_000_000),
      item('investment', 'ISA', 1_100_000),
      item('fixed', '관리비', 1_390_000),
      item('variable', '식비', 800_000),
      item('variable', '배달', 120_000),
    ])
    const n = periodNumbers(() => l, [], ['2026-12'])
    expect(n.summary.income).toBe(6_400_000)
    expect(n.incomeByMember).toEqual([3_300_000, 3_100_000])
    expect(n.summary.saving + n.summary.investment).toBe(3_100_000)
    expect(Math.round(n.summary.savingInvestRate * 100)).toBe(48)
    expect(n.variable.planned).toBe(920_000)
  })

  it('소비 기록을 저장하면 그 종류 지출이 바로 늘어난다', () => {
    const l = ledger('2026-12', [item('variable', '배달', 120_000)])
    const now = new Date()
    const confessions = [
      {
        id: 'c1',
        memberNo: 1 as const,
        category: '배달',
        kind: 'variable' as const,
        amount: 101_000,
        createdAt: now.toISOString(),
      },
    ]
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    const n = periodNumbers(() => ({ ...l, ym }), confessions, [ym])
    expect(n.variableCats.find((c) => c.category === '배달')).toMatchObject({
      planned: 120_000,
      actual: 101_000,
    })
  })

  it('연간 리포트는 있는 달만 더한다', () => {
    const map: Record<string, MonthlyLedger> = {
      '2026-01': ledger('2026-01', [item('variable', '식비', 500_000, 400_000)], true),
      '2026-03': ledger('2026-03', [item('variable', '식비', 500_000, 600_000)], true),
    }
    const n = periodNumbers((m) => map[m], [], periodYms('2026-03', 'year'))
    expect(n.variableCats).toEqual([{ category: '식비', planned: 1_000_000, actual: 1_000_000 }])
  })
})
