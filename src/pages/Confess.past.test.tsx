import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import Confess from './Confess'
import { renderScreen, seedStore } from '../test/renderScreen'
import { useLedgerStore } from '../lib/store'
import type { Confession } from '../types'

// 초보자가 1월 1일에 12월 기록 49건을 채워 넣어 본 뒤 (2027-01-01)
beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 1, 15) })
})
afterEach(() => vi.useRealTimers())

const c = (id: string, day: string, amount: number, note: string): Confession => ({
  id,
  memberNo: 2,
  kind: 'variable',
  category: '식비',
  amount,
  note,
  createdAt: new Date(`${day}T12:00:00`).toISOString(),
})
const pickDate = (day: string) =>
  fireEvent.change(document.querySelector('input[type="date"]')!, { target: { value: day } })

describe('지난 날짜 채우기', () => {
  it('날짜를 12월로 바꾸면 쓴 돈 카드도 12월 합계를 보여 준다', () => {
    seedStore({ confessions: [c('a', '2026-12-03', 30_000, '첫 장보기')] })
    renderScreen(<Confess />)
    expect(screen.getByText('이번 달 쓴 돈')).toBeInTheDocument()
    pickDate('2026-12-20')
    expect(screen.getByText('12월 쓴 돈')).toBeInTheDocument()
    expect(screen.getByText('30,000원')).toBeInTheDocument()
  })

  it('날짜를 12월로 바꾸면 12월 1일부터 기록이 다 보인다', () => {
    seedStore({ confessions: [c('a', '2026-12-03', 30_000, '첫 장보기')] })
    renderScreen(<Confess />)
    expect(screen.queryByDisplayValue('첫 장보기')).toBeNull()
    pickDate('2026-12-20')
    expect(screen.getByDisplayValue('첫 장보기')).toBeInTheDocument()
  })

  it('저장한 뒤에도 그 달 합계를 보여 준다', async () => {
    seedStore({ confessions: [c('a', '2026-12-03', 30_000, '첫 장보기')] })
    const { user } = renderScreen(<Confess />)
    pickDate('2026-12-20')
    await user.type(screen.getByPlaceholderText(/점심 9천원/), '마트 1만원')
    await user.click(screen.getByRole('button', { name: '확인하기' }))
    await user.click(screen.getByRole('button', { name: '1건 기록하기' }))
    expect(screen.getByText('12월 쓴 돈')).toBeInTheDocument()
    expect(screen.getByText('40,000원')).toBeInTheDocument()
  })
})

describe('종류 목록·저장 버튼', () => {
  it('저장 결과에서 들어온 돈을 쓴 돈에 더하지 않는다', async () => {
    seedStore({})
    const { user } = renderScreen(<Confess />)
    await user.type(
      screen.getByPlaceholderText(/점심 9천원/),
      '마트 1만원, 커피 5천원, 블로그 수익 12만원',
    )
    await user.click(screen.getByRole('button', { name: '확인하기' }))
    await user.click(screen.getByRole('button', { name: '3건 기록하기' }))
    expect(screen.getByText('나간 돈').parentElement).toHaveTextContent('15,000원')
    expect(screen.getByText('들어온 돈').parentElement).toHaveTextContent('120,000원')
    expect(screen.queryByText('135,000원')).toBeNull()
  })

  it("'기타'가 쓴 돈인지 들어온 돈인지 이름에 보인다", async () => {
    seedStore({})
    const { user } = renderScreen(<Confess />)
    await user.type(screen.getByPlaceholderText(/점심 9천원/), '뽑기 3천원')
    await user.click(screen.getByRole('button', { name: '확인하기' }))
    for (const name of ['기타 (변동지출)', '기타 (고정지출)', '기타 (들어온 돈)'])
      expect(screen.getByRole('option', { name })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: '기타' })).toBeNull()
  })

  it('이어서 바로 적어도 첫 번에 저장된다', async () => {
    seedStore({})
    const { user } = renderScreen(<Confess />)
    for (const t of ['마트 1만원', '커피 5천원']) {
      await user.type(screen.getByPlaceholderText(/점심 9천원/), t)
      await user.click(screen.getByRole('button', { name: '확인하기' }))
      await user.click(screen.getByRole('button', { name: '1건 기록하기' }))
      await user.click(screen.getByRole('button', { name: '한 건 더 기록' }))
    }
    expect(useLedgerStore.getState().confessions).toHaveLength(2)
  })

  it('두 번 빠르게 눌러도 한 번만 적힌다', async () => {
    seedStore({})
    const { user } = renderScreen(<Confess />)
    await user.type(screen.getByPlaceholderText(/점심 9천원/), '마트 1만원')
    await user.click(screen.getByRole('button', { name: '확인하기' }))
    await user.dblClick(screen.getByRole('button', { name: '1건 기록하기' }))
    expect(useLedgerStore.getState().confessions).toHaveLength(1)
  })
})
