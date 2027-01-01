import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { MonthlySpend } from '../types'
import {
  dropSpend,
  dueSpendMonths,
  isAutoSpend,
  markDone,
  monthlyTotal,
  nextSpend,
  putSpend,
  spendAmount,
  spendRecord,
} from './monthlySpends'
import { setMonthStartDay } from './format'
import { swapSpend } from './memberSwap'
import { useLedgerStore } from './store'
import { seedStore } from '../test/renderScreen'

const rule = (p: Partial<MonthlySpend> = {}): MonthlySpend => ({
  id: 'r1',
  label: '넷플릭스',
  kind: 'fixed',
  category: '구독',
  amount: 17_000,
  day: 10,
  startYm: '2026-10',
  memberNo: 1,
  ...p,
})
const at = (s: string) => new Date(`${s}T15:00:00`)

describe('매달 나가는 돈 계산', () => {
  it('할부는 합계가 전체 금액과 같고, 끝난 뒤엔 0', () => {
    const r = rule({ amount: 100_000, count: 3 })
    const all = ['2026-10', '2026-11', '2026-12', '2027-01'].map((ym) => spendAmount(r, ym))
    expect(all).toEqual([33_334, 33_333, 33_333, 0])
  })
  it('날짜가 지난 달만, 이미 적은 달 다음부터', () => {
    expect(dueSpendMonths(rule(), at('2026-12-09'))).toEqual(['2026-10', '2026-11'])
    expect(dueSpendMonths(rule({ doneYm: '2026-11' }), at('2026-12-10'))).toEqual(['2026-12'])
    expect(dueSpendMonths(rule({ doneYm: '2026-09' }), at('2026-10-10'))).toEqual(['2026-10'])
  })
  it('할부는 마지막 회차에서 멈춘다', () => {
    const r = rule({ count: 2, amount: 20_000 })
    expect(dueSpendMonths(r, at('2027-03-20'))).toEqual(['2026-10', '2026-11'])
    expect(nextSpend(r, at('2027-03-20'))).toBeNull()
  })
  it('없는 날짜는 말일로', () => {
    expect(nextSpend(rule({ day: 31, startYm: '2027-02' }), at('2027-01-05'))?.date.getDate()).toBe(
      28,
    )
  })
  it('메모에 회차가 적히고, 같은 달은 늘 같은 id', () => {
    const r = rule({ label: '냉장고', count: 3, amount: 90_000 })
    const rec = spendRecord(r, '2026-11')
    expect(rec).toMatchObject({ note: '냉장고 할부 2/3', amount: 30_000 })
    expect(spendRecord(r, '2026-11').id).toBe(rec.id)
    expect(spendRecord(r, '2026-12').id).not.toBe(rec.id)
    expect(isAutoSpend(rec, [r])).toBe(true)
    expect(isAutoSpend({ ...rec, id: 'x' }, [r])).toBe(false)
  })
  it('목록 바꾸기 — 다른 줄은 두고, 적은 달은 더 나중 것을 남긴다', () => {
    const other = rule({ id: 'r2' })
    const list = [rule({ doneYm: '2026-12' }), other]
    expect(putSpend(rule({ amount: 1, doneYm: '2026-11' }))(list)).toEqual([
      rule({ amount: 1, doneYm: '2026-12' }),
      other,
    ])
    expect(dropSpend('r1')(list)).toEqual([other])
    expect(markDone(new Map([['r2', '2026-12']]))(list)[1].doneYm).toBe('2026-12')
  })
  it('구성원 자리를 바꾸면 사람·카드도 바뀐다', () => {
    expect(swapSpend(rule({ cardOwner: 2 }))).toMatchObject({
      memberNo: 2,
      cardOwner: 1,
    })
  })
})

describe('스토어 — 소비 기록에 적기', () => {
  beforeEach(() => seedStore({ memberNo: 1 }))
  const recs = () => useLedgerStore.getState().confessions

  it('두 번 불러도 한 번만, 지워도 되살아나지 않는다', () => {
    const st = useLedgerStore.getState()
    st.changeMonthlySpends(putSpend(rule()))
    st.runMonthlySpends(at('2026-11-15'))
    st.runMonthlySpends(at('2026-11-15'))
    expect(recs()).toHaveLength(2)
    st.removeConfession(recs()[0].id)
    st.runMonthlySpends(at('2026-11-20'))
    expect(recs()).toHaveLength(1)
    st.runMonthlySpends(at('2026-12-10'))
    expect(recs()).toHaveLength(2)
  })
  it('결제 알림·손으로 이미 적은 건 건너뛰고, 금액이 같은 다른 구독은 둘 다 적는다', () => {
    const st = useLedgerStore.getState()
    const paid = { category: '구독', kind: 'fixed', amount: 17_000, memberNo: 1 } as const
    st.addConfession({ ...paid, createdAt: at('2026-10-10').toISOString() })
    st.changeMonthlySpends(putSpend(rule()))
    st.runMonthlySpends(at('2026-10-20'))
    expect(recs()).toHaveLength(1)
    st.changeMonthlySpends(putSpend(rule({ id: 'r2', label: '티빙', startYm: '2026-11' })))
    st.runMonthlySpends(at('2026-11-20'))
    expect(recs()).toHaveLength(3)
  })
  it('초기화하면 목록도 비워진다', () => {
    const st = useLedgerStore.getState()
    st.changeMonthlySpends(putSpend(rule()))
    st.resetData()
    expect(useLedgerStore.getState().profile.monthlySpends).toEqual([])
  })
})

describe('한 달 시작일이 17일인 집의 합계 (2027-01-02 점검)', () => {
  afterEach(() => setMonthStartDay(1))
  it('12월 합계에는 12월 17일부터 1월 16일 사이에 나가는 것만 들어간다', () => {
    const last = rule({ id: 'a', day: 5, amount: 30_000, count: 3, startYm: '2026-10' }) // 12월 5일에 끝
    const keep = rule({ id: 'b', day: 20, amount: 17_000 })
    expect(monthlyTotal([last, keep], '2026-12')).toBe(27_000) // 1일 시작이면 12월 5일 1만원도
    setMonthStartDay(17)
    expect(monthlyTotal([last, keep], '2026-11')).toBe(27_000) // 12월 5일은 11월 몫
    expect(monthlyTotal([last, keep], '2026-12')).toBe(17_000)
  })
})
