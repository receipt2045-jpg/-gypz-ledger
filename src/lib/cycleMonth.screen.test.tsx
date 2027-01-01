import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import Monthly from '../pages/Monthly'
import Yearly from '../pages/Yearly'
import Home from '../pages/Home'
import SideIncome from '../pages/SideIncome'
import { renderScreen, seedStore } from '../test/renderScreen'
import { defaultDayOf, setMonthStartDay } from './format'
import {
  dueRepeats,
  parsePastedRows,
  summarizeSide,
  yearSide,
  type SideIncome as SideEntry,
} from './sideIncome'
import { deriveItemsFromPrevious, resolveLedger } from './carryover'
import { useLedgerStore } from './store'
import { localSide } from './sideDb'
import { saveGuestSide } from './guest'
import type { BudgetItem, MonthlyLedger, OccasionEntry } from '../types'

// 2027-01-02 점검 — 17일에 시작하는 집의 1월 초. 오늘 1월 5일은 아직 '12월'이다
const at = (y: number, m: number, d: number) => vi.setSystemTime(new Date(y, m - 1, d, 10))

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ toFake: ['Date'] })
  at(2027, 1, 5)
  setMonthStartDay(17)
})
afterEach(() => {
  vi.useRealTimers()
  setMonthStartDay(1)
})

/** 17일에 시작하는 집 (스토어가 프로필을 보고 한 달 시작일을 맞춘다) */
const seed = (data: Parameters<typeof seedStore>[0]) => {
  seedStore(data)
  const { profile } = useLedgerStore.getState()
  useLedgerStore.setState({ profile: { ...profile, monthStartDay: 17 } })
}
const occasion = (id: string, date: string, amount: number): OccasionEntry => ({
  id,
  date,
  category: '경조사',
  title: id,
  amount,
})
const item = (over: Partial<BudgetItem>): BudgetItem => ({
  id: 'x',
  group: 'fixed',
  category: '보험',
  member: 1,
  planned: 100_000,
  actual: 0,
  ...over,
})
const side = (earnedOn: string, amount: number, over: Partial<SideEntry> = {}): SideEntry =>
  ({
    id: earnedOn,
    memberNo: 1,
    kind: 'cash',
    category: '앱테크',
    amount,
    earnedOn,
    createdAt: `${earnedOn}T12:00:00.000Z`,
    ...over,
  }) as SideEntry

describe('비정기 지출 (계산-6·10)', () => {
  it('채워 두는 날짜는 오늘이 그 달 안이면 오늘, 아니면 그 달 첫날', () => {
    expect(defaultDayOf('2026-12')).toBe('2027-01-05')
    expect(defaultDayOf('2026-11')).toBe('2026-11-17')
    setMonthStartDay(1)
    expect(defaultDayOf('2027-01')).toBe('2027-01-05')
    expect(defaultDayOf('2026-12')).toBe('2026-12-01')
  })

  it('1월 초에 적어도 보고 있는 12월에 바로 보인다', async () => {
    seed({})
    const { user } = renderScreen(<Monthly />)
    const section = screen.getByText('비정기 지출').closest('div')!
    await user.click(section.querySelector('button')!)
    await user.type(screen.getByPlaceholderText('내용 (예: 친구 결혼식)'), '친구 결혼식')
    await user.type(screen.getByPlaceholderText('금액'), '100000')
    await user.click(screen.getByRole('button', { name: '추가하기' }))
    expect(useLedgerStore.getState().occasions[0].date).toBe('2027-01-05')
    expect(screen.getByLabelText('친구 결혼식 내용')).toBeInTheDocument()
  })

  it('연간 화면은 올해로 열리고, 1월 초 지출은 12월이 든 해에 들어간다 (계산-10·17)', async () => {
    seed({})
    useLedgerStore.setState({
      occasions: [
        occasion('일월초', '2027-01-05', 70_000),
        occasion('일월말', '2027-01-20', 30_000),
      ],
      profile: { ...useLedgerStore.getState().profile, startYear: 2024 },
    })
    const { user } = renderScreen(<Yearly />)
    expect(screen.getByRole('heading', { name: '2026년' })).toBeInTheDocument()
    expect(screen.getByText('70,000원', { selector: 'span' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '다음 해' }))
    expect(screen.getByText('30,000원', { selector: 'span' })).toBeInTheDocument()
  })
})

describe('부수입도 가계부와 같은 한 달로 (계산-7)', () => {
  it('1월 5일 부수입은 12월, 1월 20일은 1월 합계에 들어간다', () => {
    const list = [side('2026-12-10', 1), side('2027-01-05', 20), side('2027-01-20', 300)]
    expect(summarizeSide(list, '2026-11').cash).toBe(1)
    expect(summarizeSide(list, '2026-12').cash).toBe(20)
    expect(summarizeSide(list, '2027-01').cash).toBe(300)
    expect(yearSide(list, '2026-12').cash).toBe(21)
  })

  it("해를 안 적은 '1/5'는 보고 있는 12월 안의 날짜로 읽는다", () => {
    const opts = {
      year: '2026',
      ym: '2026-12',
      names: ['남편', '아내'] as [string, string],
      me: 1 as const,
    }
    const { rows } = parsePastedRows('1/5\t번 돈\t앱테크\t1,000\n12/20\t번 돈\t앱테크\t2,000', opts)
    expect(rows.map((r) => r.earnedOn)).toEqual(['2027-01-05', '2026-12-20'])
  })

  it('매달 저절로 적는 건 날짜의 달로 세서 같은 달에 두 번 적지 않는다', () => {
    const first = side('2026-11-05', 1000, { id: 's1', repeat: true })
    const due = dueRepeats([first], '2027-01-05')
    expect(due.map((d) => d.earnedOn)).toEqual(['2026-12-05', '2027-01-05'])
    expect(dueRepeats([first, ...due], '2027-01-05')).toEqual([])
  })

  it('1월 5일에 적은 부수입이 지금 열리는 12월 화면에 보인다', async () => {
    saveGuestSide({ entries: [side('2027-01-05', 77_000)], settles: [] })
    seed({})
    useLedgerStore.setState({ guest: true })
    renderScreen(<SideIncome />)
    expect(await screen.findByText('2026년 12월')).toBeInTheDocument()
    expect(screen.getByText('12월 17일 ~ 1월 16일')).toBeInTheDocument()
    expect((await screen.findAllByText('77,000원')).length).toBeGreaterThan(0)
  })

  it('마감한 달에 나중에 적은 돈은 아직 안 보냈다고 알려 준다', async () => {
    const api = localSide({ entries: [], settles: [] }, saveGuestSide)
    at(2026, 12, 31)
    await api.settle('2026-12', [])
    at(2027, 1, 5)
    await api.add({
      memberNo: 1,
      kind: 'cash',
      category: '앱테크',
      amount: 5_000,
      earnedOn: '2027-01-05',
    })
    seed({})
    useLedgerStore.setState({ guest: true })
    renderScreen(<SideIncome />)
    expect(
      await screen.findByText(/마감한 뒤에 적은 부수입 5,000원은 아직 안 보냈어요/),
    ).toBeInTheDocument()
  })
})

describe('홈 안내가 뜨는 날 (계산-8)', () => {
  const ledger = (ym: string, over: Partial<MonthlyLedger> = {}): MonthlyLedger => ({
    ym,
    items: [item({ group: 'income', category: '월급', actual: 100_000 }), item({ id: 'y' })],
    closed: false,
    ...over,
  })
  const open = (ledgers: MonthlyLedger[]) => {
    seed({ ledgers })
    return renderScreen(<Home />)
  }

  it('시작하고 9일째(12월 25일)에는 정산하라고 하지 않는다', () => {
    at(2026, 12, 25)
    open([ledger('2026-11'), ledger('2026-12')])
    expect(screen.queryByText(/이번 달 정산할 때예요/)).not.toBeInTheDocument()
  })

  it('끝나기 7일 전(1월 10일)부터 정산하라고 한다', () => {
    at(2027, 1, 9)
    const first = open([ledger('2026-11'), ledger('2026-12')])
    expect(screen.queryByText(/이번 달 정산할 때예요/)).not.toBeInTheDocument()
    first.unmount()
    at(2027, 1, 10)
    open([ledger('2026-11'), ledger('2026-12')])
    expect(screen.getByText(/이번 달 정산할 때예요/)).toBeInTheDocument()
  })

  it('새 달이 시작한 1월 17일에는 예산을 세우라고 하고, 1월 5일에는 안 한다', () => {
    at(2027, 1, 17)
    const empty = [ledger('2026-11', { items: [item({ planned: 0 })] })]
    const first = open(empty)
    expect(screen.getByText(/이번 달 예산 세울 때예요/)).toBeInTheDocument()
    first.unmount()
    at(2027, 1, 5)
    open(empty)
    expect(screen.queryByText(/이번 달 예산 세울 때예요/)).not.toBeInTheDocument()
  })
})

describe('0원으로 정산한 고정비 (계산-16)', () => {
  const prev = (closed: boolean): MonthlyLedger => ({ ym: '2026-11', items: [item({})], closed })

  it('정산을 끝낸 달의 0원은 다음 달에도 0원', () => {
    expect(resolveLedger([prev(true)], '2026-12').items[0]).toMatchObject({ planned: 0, actual: 0 })
  })

  it('정산 전이면 지금처럼 계획한 금액을 이어 온다', () => {
    expect(resolveLedger([prev(false)], '2026-12').items[0].planned).toBe(100_000)
  })

  it('변동지출 예산은 안 쓴 달에도 그대로 이어진다', () => {
    const [v] = deriveItemsFromPrevious([item({ group: 'variable' })], '2026-12', true)
    expect(v).toMatchObject({ planned: 100_000, actual: 0 })
  })
})
