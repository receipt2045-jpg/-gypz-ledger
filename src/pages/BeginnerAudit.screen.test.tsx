import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import Checkup from './Checkup'
import Confess from './Confess'
import Settings from './Settings'
import MonthSpendCard from '../components/MonthSpendCard'
import AmountInput from '../components/AmountInput'
import { NetWorthCard } from '../components/HomeDashboard'
import { renderScreen, savedItems, seedStore, TEST_YM } from '../test/renderScreen'
import { useLedgerStore } from '../lib/store'
import { guestToHousehold, readGuestMe, readGuestSide, saveGuestSide } from '../lib/guest'
import { localSide } from '../lib/sideDb'
import { currentYm } from '../lib/format'
import { LOGIN_EVENT } from '../components/PreviewBar'
import type { BudgetItem } from '../types'

// 초보자 검수 (2026-12-22) — 처음 쓰는 사람이 틀린 숫자를 보거나 헷갈린 자리
const row = (id: string, group: BudgetItem['group'], category: string, planned: number) => ({
  id,
  group,
  category,
  member: 2 as const,
  planned,
  actual: planned,
})

beforeEach(() => {
  localStorage.clear()
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})
afterEach(() => useLedgerStore.setState({ guest: false }))

describe('정산 — 적어 둔 소비가 빠졌으면 끝내기 전에 묻는다', () => {
  const start = async () => {
    seedStore({
      ledgers: [
        {
          ym: TEST_YM,
          items: [row('a', 'income', '주수입', 3_000_000)],
          closed: false,
          settledMembers: [],
        },
      ],
      confessions: [
        {
          id: 'c1',
          memberNo: 2,
          kind: 'variable',
          category: '생활용품',
          amount: 207_500,
          createdAt: `${TEST_YM}-05T03:00:00.000Z`,
        },
      ],
    })
    const { user } = renderScreen(<Checkup />)
    await user.click(screen.getByRole('button', { name: /아내/ }))
    for (let i = 0; i < 3; i++) await user.click(screen.getByRole('button', { name: '다음' }))
    await user.click(screen.getByRole('button', { name: '정산 완료하기' }))
    const sheet = within(screen.getByRole('dialog', { name: '정산에 빠진 기록' }))
    expect(sheet.getByText('나간 돈 207,500원')).toBeInTheDocument()
    return { user, sheet }
  }

  it('넣고 끝내기 — 기록한 금액이 정산에 들어간다', async () => {
    const { user, sheet } = await start()
    await user.click(sheet.getByRole('button', { name: '넣고 끝내기' }))
    await screen.findByText(/정산 완료/)
    expect(savedItems().find((it) => it.category === '생활용품')?.actual).toBe(207_500)
  })

  it('빼고 끝내기 — 그대로 끝난다', async () => {
    const { user, sheet } = await start()
    await user.click(sheet.getByRole('button', { name: '빼고 끝내기' }))
    await screen.findByText(/정산 완료/)
    expect(savedItems().some((it) => it.category === '생활용품')).toBe(false)
  })
})

describe('소비 기록 — 어제·현금·환불', () => {
  it('어제 현금으로 쓴 건 어제 날짜·현금으로 저장된다', async () => {
    seedStore({ memberNo: 2 })
    const { user } = renderScreen(<Confess />)
    await user.type(screen.getByRole('textbox'), '어제 마트 현금 3만원')
    await user.click(screen.getByRole('button', { name: '확인하기' }))
    expect(screen.getByText('나간 돈 30,000원')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '1건 기록하기' }))
    const c = useLedgerStore.getState().confessions[0]
    const y = new Date()
    y.setDate(y.getDate() - 1)
    expect(new Date(c.createdAt).toLocaleDateString('sv-SE')).toBe(y.toLocaleDateString('sv-SE'))
    expect(c.cash).toBe(true)
    expect(c.cardOwner).toBeUndefined()
  })

  it('환불만 적으면 지출로 적지 않고 알려 준다', async () => {
    seedStore({ memberNo: 2 })
    const { user } = renderScreen(<Confess />)
    await user.type(screen.getByRole('textbox'), '스타벅스 환불 5000원')
    await user.click(screen.getByRole('button', { name: '확인하기' }))
    expect(screen.getByText(/환불·취소는 새로 적지 말고/)).toBeInTheDocument()
    expect(useLedgerStore.getState().confessions).toHaveLength(0)
  })
})

describe('로그인 없이 쓰는 사람', () => {
  it('나는 아내를 고르면 아내 기록이 된다', async () => {
    seedStore({ memberNo: 1 })
    useLedgerStore.setState({ guest: true })
    const { user } = renderScreen(<Confess />)
    await user.click(screen.getByRole('button', { name: '나는 아내' }))
    expect(readGuestMe()).toBe(2)
    expect(useLedgerStore.getState().memberNo).toBe(2)
    expect(screen.getByRole('button', { name: '쓴 사람 아내' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.queryByText('나는 누구예요?')).toBeNull()
  })

  it('아내로 적던 사람이 구성원 1로 로그인하면 1·2를 맞바꾼다', () => {
    seedStore({ memberNo: 2 })
    useLedgerStore.getState().addConfession({ category: '식비', kind: 'variable', amount: 7_000 })
    const data = useLedgerStore.getState().exportData()
    const empty = { ...data, confessions: [], ledgers: [], snapshots: [], occasions: [] }
    expect(guestToHousehold(data, empty, 1, 2).confessions[0].memberNo).toBe(1)
    expect(guestToHousehold(data, empty, 2, 2).confessions[0].memberNo).toBe(2)
  })

  it('부수입은 화면을 나갔다 와도 남는다', async () => {
    await localSide(readGuestSide(), saveGuestSide).add({
      memberNo: 1,
      kind: 'cash',
      category: '원고료',
      amount: 12_000,
      earnedOn: `${TEST_YM}-01`,
    })
    const again = await localSide(readGuestSide(), saveGuestSide).load()
    expect(again.entries.map((e) => e.amount)).toEqual([12_000])
  })

  it('설정엔 탈퇴·비밀번호 대신 로그인만', async () => {
    seedStore({ memberNo: 1 })
    useLedgerStore.setState({ guest: true })
    const onLogin = vi.fn()
    window.addEventListener(LOGIN_EVENT, onLogin)
    const { user } = renderScreen(<Settings />)
    expect(screen.queryByRole('button', { name: /회원 탈퇴/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /로그아웃/ })).toBeNull()
    expect(screen.getByRole('button', { name: /이 기기 기록 지우기/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '로그인하기' }))
    expect(onLogin).toHaveBeenCalled()
    window.removeEventListener(LOGIN_EVENT, onLogin)
  })
})

describe('숫자 안내', () => {
  it('생활비를 공동으로만 넣었으면 두 사람 기록을 합쳐 남은 돈을 보여 준다', () => {
    const ym = currentYm()
    const c = (id: string, memberNo: 1 | 2, amount: number) => ({
      id,
      memberNo,
      kind: 'variable' as const,
      category: '식비',
      amount,
      createdAt: new Date().toISOString(),
    })
    seedStore({
      memberNo: 1,
      ledgers: [
        {
          ym,
          items: [{ ...row('l', 'variable', '생활비', 1_500_000), shared: true }],
          closed: false,
          settledMembers: [],
        },
      ],
      confessions: [c('1', 1, 100_000), c('2', 2, 200_000)],
    })
    renderScreen(<MonthSpendCard />)
    expect(screen.getByText('1,200,000원 남았어요')).toBeInTheDocument()
  })

  it('원 단위 칸에 5000을 넣으면 만원으로 적은 건지 되묻는다', async () => {
    const onChange = vi.fn()
    const { user } = renderScreen(
      <AmountInput value={5_000} onChange={onChange} askBelow={100_000} />,
    )
    await user.click(screen.getByRole('button', { name: '5,000만원으로 바꾸기' }))
    expect(onChange).toHaveBeenCalledWith(50_000_000)
  })

  it('1조원이 넘는 금액은 받지 않는다', async () => {
    const onChange = vi.fn()
    const { user } = renderScreen(<AmountInput man value={0} onChange={onChange} />)
    await user.click(screen.getByRole('textbox'))
    await user.paste('99999999999999999999')
    expect(onChange).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('1조원까지')
  })

  it('처음 넣은 자산은 지난달과 견주지 않는다', () => {
    renderScreen(
      <NetWorthCard
        title="12월 순자산"
        netWorth={230_000_000}
        prevNetWorth={0}
        first
        items={[{ id: 'a', kind: 'asset', group: 'cash', name: '통장', amount: 230_000_000 }]}
        owners={['남편', '아내', '공동']}
        onOpen={() => {}}
      />,
    )
    expect(screen.getByText('첫 자산 기록이에요')).toBeInTheDocument()
    expect(screen.queryByText(/지난달보다/)).toBeNull()
  })
})
