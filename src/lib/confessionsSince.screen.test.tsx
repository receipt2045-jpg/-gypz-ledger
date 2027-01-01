import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import TodayCard from '../components/TodayCard'
import Yearly from '../pages/Yearly'
import Home from '../pages/Home'
import YearEndTax from '../pages/YearEndTax'
import { renderScreen, seedStore } from '../test/renderScreen'
import { useLedgerStore } from './store'
import { summarizeChild } from './childMoney'
import { YEAREND_SAVE_KEY, cardSpentFromConfessions, readYearEndInput } from './yearEndTax'
import type { Confession } from '../types'

const between = vi.hoisted(() => vi.fn())
vi.mock('./db', async (orig) => ({
  ...(await orig<typeof import('./db')>()),
  fetchConfessionsBetween: between,
}))

const rec = (id: string, d: Date, over: Partial<Confession> = {}): Confession => ({
  id,
  memberNo: 1,
  kind: 'variable',
  category: '식비',
  amount: 10_000,
  createdAt: d.toISOString(),
  ...over,
})
const at = (y: number, m: number, d: number) => vi.setSystemTime(new Date(y, m - 1, d, 10))

/** 로그인한 집. 오늘부터 62일 전까지만 읽어 둔 상태 */
function online(confessions: Confession[] = [], ledgers = {}) {
  seedStore({ confessions, ...ledgers })
  const from = new Date()
  from.setDate(from.getDate() - 62)
  useLedgerStore.setState({ householdId: 'h1', confessionsFrom: from.toISOString() })
}
const salary = (over = {}) =>
  localStorage.setItem(
    YEAREND_SAVE_KEY,
    JSON.stringify({ gross1: 40_000_000, gross2: 40_000_000, spent1: 0, spent2: 0, ...over }),
  )

beforeEach(() => {
  localStorage.clear()
  between.mockReset().mockResolvedValue([])
  vi.useFakeTimers({ toFake: ['Date'] })
  at(2027, 6, 10)
})
afterEach(() => {
  vi.useRealTimers()
})

describe('누구 카드로 쓸까 (계산-12)', () => {
  it('1월에 쓴 카드값까지 읽어 온 뒤에 추천한다', async () => {
    salary()
    online([rec('may', new Date(2027, 4, 20), { cardOwner: 1, amount: 50_000 })])
    let done!: (v: Confession[]) => void
    between.mockReturnValue(new Promise((r) => (done = r)))
    renderScreen(<TodayCard />)
    expect(screen.getByText(/올해 카드값을 불러오는 중이에요/)).toBeInTheDocument()
    expect(screen.queryByText(/오늘 긁을 땐/)).not.toBeInTheDocument()
    expect(between.mock.calls[0][1]).toEqual(new Date(2027, 0, 1))

    done([rec('jan', new Date(2027, 0, 10), { cardOwner: 2, amount: 3_000_000 })])
    expect(await screen.findByText('아내 카드')).toBeInTheDocument()
  })

  it('못 읽었으면 추천 대신 못 불러왔다고 하고, 저절로 되풀이하지 않는다', async () => {
    salary()
    online()
    between.mockRejectedValue(new Error('offline'))
    renderScreen(<TodayCard />)
    expect(await screen.findByText(/올해 카드값을 못 불러왔어요/)).toBeInTheDocument()
    expect(between).toHaveBeenCalledTimes(1)
  })

  it('두 사람 카드값을 직접 넣었으면 읽을 필요가 없다', () => {
    salary({ spent1: 1_000_000, spent2: 2_000_000, year: '2027' })
    online()
    renderScreen(<TodayCard />)
    expect(screen.getByText(/오늘 긁을 땐/)).toBeInTheDocument()
    expect(between).not.toHaveBeenCalled()
  })

  it('1월 1일 아침에 쓴 돈은 올해 것으로 센다', () => {
    const morning = rec('a', new Date(2027, 0, 1, 7), { cardOwner: 1 })
    const night = rec('b', new Date(2026, 11, 31, 23), { cardOwner: 1 })
    expect(cardSpentFromConfessions([morning, night], '2027')).toEqual([10_000, 0])
    expect(cardSpentFromConfessions([morning, night], '2026')).toEqual([10_000, 0])
    const sum = summarizeChild(
      [morning, night].map((r) => ({ ...r, child: '아이' })) as never,
      '아이',
      new Date(2027, 0, 2),
    )
    expect(sum.yearTotal).toBe(10_000)
  })
})

describe('정산 안 한 옛 달 (계산-11)', () => {
  const ledgers = [
    {
      ym: '2027-02',
      closed: false,
      items: [
        {
          id: 'v',
          group: 'variable' as const,
          category: '식비',
          member: 1 as const,
          planned: 300_000,
          actual: 0,
        },
      ],
    },
  ]
  const old = [rec('feb', new Date(2027, 1, 10), { amount: 250_000 })]
  const feb = () => screen.getByText('식비').closest('tr')!.querySelectorAll('td')[2].textContent

  it('연간 표는 그 달 기록을 읽어 와 채운다', async () => {
    online([], { ledgers })
    between.mockResolvedValue(old)
    renderScreen(<Yearly />)
    expect(feb()).toBe('…')
    await waitFor(() => expect(feb()).toBe('25'))
  })

  it('못 읽으면 숫자 대신 다시 불러오기를 보여 준다', async () => {
    online([], { ledgers })
    between.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(old)
    const { user } = renderScreen(<Yearly />)
    await user.click(await screen.findByRole('button', { name: '다시 불러오기' }))
    await waitFor(() => expect(feb()).toBe('25'))
    expect(screen.queryByText('지난 소비 기록을 못 불러왔어요')).not.toBeInTheDocument()
  })

  it('정산을 끝낸 달뿐이면 읽지 않는다', () => {
    online([], { ledgers: [{ ...ledgers[0], closed: true }] })
    renderScreen(<Yearly />)
    expect(between).not.toHaveBeenCalled()
  })

  it('홈 연간 리포트도 읽어 온 뒤에 지출을 보여 준다', async () => {
    online([], { ledgers })
    between.mockResolvedValue(old)
    const { user } = renderScreen(<Home />)
    expect(between).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: /2027년 6월/ }))
    await user.click(screen.getByRole('menuitem', { name: '연간 리포트' }))
    await waitFor(() => expect(between).toHaveBeenCalledTimes(1))
    expect(await screen.findByText('2027년 변동지출')).toBeInTheDocument()
    expect(screen.getAllByText(/25만/).length).toBeGreaterThan(0)
  })
})

describe('겹친 읽기가 실패할 때', () => {
  it('더 뒤쪽 경계로 되돌려 빈 구간을 남기지 않는다', async () => {
    online()
    const start = useLedgerStore.getState().confessionsFrom
    const fail: ((e: Error) => void)[] = []
    between.mockImplementation(() => new Promise((_, no) => fail.push(no)))
    const load = useLedgerStore.getState().loadOlderConfessions
    const a = load(new Date(2027, 2, 1))
    const b = load(new Date(2027, 0, 1))
    fail[0](new Error('x'))
    await a
    fail[1](new Error('x'))
    await b
    expect(useLedgerStore.getState()).toMatchObject({
      confessionsFrom: start,
      olderLoading: 0,
      olderFailed: true,
    })
  })
})

describe('연속 기록 (계산-14)', () => {
  const days = (n: number) =>
    Array.from({ length: n }, (_, i) => rec(`d${i}`, new Date(2027, 5, 10 - i, 9), { memberNo: 2 }))

  it('읽어 둔 62일이 꽉 차면 60일 넘게', () => {
    online(days(62))
    renderScreen(<TodayCard />)
    expect(screen.getByText(/60일 넘게 연속/)).toBeInTheDocument()
  })

  it('중간에 끊겼거나 더 앞까지 읽어 뒀으면 정확한 숫자', () => {
    online(days(30))
    const first = renderScreen(<TodayCard />)
    expect(screen.getByText(/30일 연속/)).toBeInTheDocument()
    first.unmount()
    online(days(100))
    useLedgerStore.setState({ confessionsFrom: new Date(2027, 0, 1).toISOString() })
    renderScreen(<TodayCard />)
    expect(screen.getByText(/100일 연속/)).toBeInTheDocument()
  })
})

describe('연말정산 화면의 해 (계산-13)', () => {
  const last = { gross1: 50_000_000, gross2: 40_000_000, spent1: 20_000_000, spent2: 9_000_000 }

  it('1~2월에는 작년에 넣은 금액을 그대로 보여 주고, 올해 것으로 바꿔 볼 수 있다', async () => {
    at(2027, 2, 28)
    localStorage.setItem(YEAREND_SAVE_KEY, JSON.stringify({ ...last, year: '2026' }))
    seedStore({})
    const { user } = renderScreen(<YearEndTax />)
    expect(screen.getByText('2026년에 각자 카드로 쓴 돈')).toBeInTheDocument()
    expect(screen.getByDisplayValue('20,000,000')).toBeInTheDocument()
    expect(screen.getByText(/세금이 약 .*원 줄어요/)).toBeInTheDocument()
    expect(screen.queryByText(/쓰는 게 유리해요/)).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '올해 것 보기' }))
    expect(screen.getByText('올해 각자 카드로 쓴 돈')).toBeInTheDocument()
    expect(screen.queryByDisplayValue('20,000,000')).not.toBeInTheDocument()
    expect(screen.getByDisplayValue('50,000,000')).toBeInTheDocument()

    // 올해 금액을 넣어도 작년 금액은 남는다
    const spent = screen.getByText('올해 각자 카드로 쓴 돈').parentElement!
    await user.type(spent.querySelector('input')!, '700000')
    expect(readYearEndInput('2027').spent1).toBe(700_000)
    expect(readYearEndInput('2026')).toMatchObject(last)
    await user.click(screen.getByRole('button', { name: '지난해 것 보기' }))
    expect(screen.getByDisplayValue('20,000,000')).toBeInTheDocument()
  })

  it('3월부터는 올해 것만 보여 주고 작년 금액은 지우지 않는다', () => {
    at(2027, 3, 1)
    localStorage.setItem(YEAREND_SAVE_KEY, JSON.stringify({ ...last, year: '2026' }))
    seedStore({})
    renderScreen(<YearEndTax />)
    expect(screen.getByText('올해 각자 카드로 쓴 돈')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /것 보기/ })).not.toBeInTheDocument()
    expect(readYearEndInput('2026').spent1).toBe(20_000_000)
  })

  it('해를 안 적던 때의 금액은 2026년 것으로 본다', () => {
    at(2027, 1, 2)
    localStorage.setItem(YEAREND_SAVE_KEY, JSON.stringify(last))
    expect(readYearEndInput('2026').spent1).toBe(20_000_000)
    expect(readYearEndInput()).toMatchObject({ gross1: 50_000_000, spent1: 0, spent2: 0 })
  })
})
