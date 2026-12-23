import { describe, expect, it } from 'vitest'
import {
  applyCuts, cellsFromRecords, classifyShop, cutsForBudget, cutTotal, goalMonth, ledgerAverages, peakMonths, recurringShops,
  reviewOf, safeToAsk, savingPct, suggestCuts, tenOff, yearGoalOpen,
} from './yearGoal'
import { DEFAULT_CATEGORIES } from './constants'
import type { BudgetItem, Confession, MonthlyLedger } from '../types'

const item = (o: Partial<BudgetItem>): BudgetItem => ({ id: Math.random().toString(), group: 'variable', category: '식비', member: 1, planned: 0, actual: 0, ...o })
const ledger = (ym: string, items: BudgetItem[], closed = true): MonthlyLedger => ({ ym, items, closed })
const rec = (o: Partial<Confession>): Confession => ({ id: Math.random().toString(), memberNo: 1, category: '식비', kind: 'variable', amount: 1000, createdAt: '2026-05-10T03:00:00Z', ...o })

describe('소비 기록에서 모으기', () => {
  it('정산한 금액과 기록을 두 번 세지 않는다', () => {
    const cells = cellsFromRecords([ledger('2026-05', [item({ actual: 5000 })])], [rec({ amount: 4000 }), rec({ category: '카페', amount: 700 })])
    expect(cells.map((c) => [c.category, c.amount]).sort()).toEqual([['식비', 5000], ['카페', 700]])
  })
  it('예산만 세운 금액·수입·무지출은 쓴 돈이 아니다', () => {
    expect(cellsFromRecords([ledger('2026-05', [item({ planned: 9000 })], false)], [rec({ kind: 'income', category: '주수입' }), rec({ category: '무지출', amount: 0 })])).toEqual([])
  })
})

describe('돌아보기', () => {
  const cell = (ym: string, amount: number, category = '식비') => ({ ym, amount, category, kind: 'variable' as const })
  it('자료 있는 달 수로 나누고, 12개월보다 앞선 달과 앞날은 뺀다', () => {
    const r = reviewOf([cell('2025-01', 99999), cell('2026-11', 100), cell('2026-12', 300), cell('2027-03', 999)], true, '2026-12')
    expect(r.months.map((m) => m.ym)).toEqual(['2026-11', '2026-12'])
    expect(r.average).toBe(200)
    expect(peakMonths(r)).toEqual(['2026-12'])
  })
  it('안 끝난 이번 달은 빼고, 이번 달뿐이면 쓴다', () => {
    expect(reviewOf([cell('2026-11', 100), cell('2026-12', 10)], false, '2026-12').average).toBe(100)
    expect(reviewOf([cell('2026-12', 10)], false, '2026-12').average).toBe(10)
  })
  it('자료가 없으면 빈 결과', () => expect(reviewOf([]).average).toBe(0))
  it('매달 나가는 돈 — 건너뛴 달이 있으면 아니다', () => {
    const t = (date: string, merchant: string, amount = 10000) => ({ date, merchant, amount, time: '', approval: '', member: 1 as const })
    const got = recurringShops([
      t('2026-01-03', '구독'), t('2026-02-03', '구독'), t('2026-03-03', '구독', 10500),
      t('2026-01-03', '가끔'), t('2026-02-03', '가끔'), t('2026-04-03', '가끔'),
    ])
    expect(got).toEqual([{ name: '구독', amount: 10500 }])
  })
})

describe('분류', () => {
  it('가르친 가게가 내장 사전보다 먼저', () => {
    expect(classifyShop('하늘 마트', DEFAULT_CATEGORIES, {})?.category).toBe('식비')
    expect(classifyShop('하늘 마트', DEFAULT_CATEGORIES, { 하늘마트: '육아' })?.category).toBe('육아')
  })
  it('사람 이름·번호는 AI에 보내지 않는다', () => {
    expect(safeToAsk('김민수')).toBe(false)
    expect(safeToAsk('송금 010-1234-5678')).toBe(false)
    expect(safeToAsk('하늘상사')).toBe(true)
  })
})

describe('저축률과 목표', () => {
  it('저축률은 (저축+투자)÷수입, 수입 0이면 0', () => {
    expect(savingPct(5_000_000, 1_750_000)).toBe(35)
    expect(savingPct(0, 100)).toBe(0)
    expect(ledgerAverages([ledger('2026-05', [item({ group: 'income', actual: 100 }), item({ group: 'saving', actual: 20 }), item({ group: 'investment', actual: 10 })])], ['2026-05'])).toEqual({ income: 100, saving: 30 })
  })
  it('변동지출 상위 3개를 10% 줄여 제안한다', () => {
    const cat = (category: string, man: number, kind: 'fixed' | 'variable' = 'variable') => ({ category, kind, average: man * 10000 })
    const cuts = suggestCuts([cat('주거', 90, 'fixed'), cat('식비', 60), cat('기타', 50), cat('외식', 40), cat('배달', 30), cat('카페', 10)])
    expect(cuts.map((c) => [c.category, c.to / 10000])).toEqual([['식비', 54], ['외식', 36], ['배달', 27]])
    expect(cutTotal(cuts)).toBe(130000)
  })
  it('줄지 않는 제안이 없고, 이미 더 낮은 예산은 올리지 않는다', () => {
    expect(tenOff(106_000)).toBe(90_000)
    const l = ledger('2027-01', [item({ planned: 500_000 })], false)
    expect(cutsForBudget(l, [{ category: '식비', from: 780_000, to: 700_000 }, { category: '카페', from: 100_000, to: 90_000 }]).map((c) => c.category)).toEqual(['카페'])
  })
  it('예산은 고른 분류만, 지금 비율대로 나누고 합이 맞는다', () => {
    const before = ledger('2027-01', [item({ id: 'a', planned: 400000 }), item({ id: 'b', member: 2, planned: 200000 }), item({ id: 'c', category: '교통', planned: 70000 })], false)
    const after = applyCuts(before, [{ category: '식비', from: 600000, to: 540000 }, { category: '배달', from: 300000, to: 270000 }], 2)
    expect(after.items.map((i) => [i.category, i.member, i.planned])).toEqual([['식비', 1, 360000], ['식비', 2, 180000], ['교통', 1, 70000], ['배달', 2, 270000]])
    expect(before.items[0].planned).toBe(400000)
  })
  it('목표 달과 여는 기간', () => {
    expect(goalMonth('2026-12')).toBe('2027-01')
    expect(goalMonth('2027-01')).toBe('2027-01')
    expect(yearGoalOpen(new Date(2027, 0, 31, 23))).toBe(true)
    expect(yearGoalOpen(new Date(2027, 1, 1))).toBe(false)
  })
})
