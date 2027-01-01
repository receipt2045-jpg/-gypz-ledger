import { describe, expect, it } from 'vitest'
import { soFar } from './soFar'
import type { BudgetItem, MonthlyLedger } from '../types'

const item = (
  member: 1 | 2,
  group: BudgetItem['group'],
  category: string,
  planned: number,
  actual = 0,
): BudgetItem => ({ id: `${member}${group}${category}`, member, group, category, planned, actual })
const ledger = (items: BudgetItem[], more: Partial<MonthlyLedger> = {}): MonthlyLedger => ({
  ym: '2026-12',
  closed: false,
  settledMembers: [],
  items,
  ...more,
})

describe('soFar — 지금까지 기록까지 넣은 이 달 숫자', () => {
  it('예산은 남편 칸, 기록은 아내가 한 통신비를 두 번 세지 않는다', () => {
    const r = soFar(ledger([item(1, 'fixed', '통신', 100_000)]), new Map([['2:fixed:통신', 90_000]]))
    expect(r.fixed).toBe(100_000)
  })
  it('변동지출은 예산이 아니라 기록한 만큼', () => {
    const r = soFar(
      ledger([item(1, 'income', '주수입', 3_000_000), item(1, 'variable', '식비', 500_000)]),
      new Map([['1:variable:식비', 200_000]]),
    )
    expect(r).toMatchObject({ variable: 200_000, left: 2_800_000 })
  })
  it('정산한 사람 몫은 정산 금액만 — 기록을 더 얹지 않는다', () => {
    const r = soFar(
      ledger([item(1, 'variable', '식비', 500_000, 300_000)], { settledMembers: [1] }),
      new Map([
        ['1:variable:식비', 250_000],
        ['2:variable:식비', 50_000],
      ]),
    )
    expect(r.variable).toBe(350_000)
  })
})
