import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useNavigate } from 'react-router-dom'
import Confess from './Confess'
import { seedStore } from '../test/renderScreen'
import { useLedgerStore } from '../lib/store'
import { setMonthStartDay } from '../lib/format'
import type { Confession } from '../types'

// 소비 기록 — 적던 내용·뒤로 가기·되돌리기·달력 합계 (2027-01-02 점검)
beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 12, 15) })
})
afterEach(() => {
  vi.useRealTimers()
  setMonthStartDay(1)
  useLedgerStore.setState({ guest: false })
})

let go: (n: number) => void = () => {}
function Nav() {
  const navigate = useNavigate()
  go = (n) => act(() => navigate(n))
  return null
}
function open(confessions: Confession[] = []) {
  seedStore({ memberNo: 1, confessions })
  useLedgerStore.setState({ guest: true })
  const user = userEvent.setup()
  const shown = render(
    <MemoryRouter initialEntries={['/', '/confess']}>
      <Nav />
      <Confess />
    </MemoryRouter>,
  )
  return { user, ...shown }
}
const box = () => screen.getByPlaceholderText<HTMLTextAreaElement>(/점심 9천원/)
const TEXT = '점심 9천원, 커피 5500원'

describe('소비 기록 — 적던 내용 지키기', () => {
  it('나갔다 와도 적던 글이 남고, 저장하면 비워진다', async () => {
    const first = open()
    await first.user.type(box(), TEXT)
    first.unmount()

    const { user, unmount } = open()
    expect(box().value).toBe(TEXT)
    await user.click(screen.getByRole('button', { name: '확인하기' }))
    await user.click(screen.getByRole('button', { name: '2건 기록하기' }))
    unmount()

    open()
    expect(box().value).toBe('')
  })

  it('확인 화면에서 새로고침해도 확인 화면부터', async () => {
    const first = open()
    await first.user.type(box(), TEXT)
    await first.user.click(screen.getByRole('button', { name: '확인하기' }))
    first.unmount()
    open()
    expect(screen.getByText('이렇게 기록할까요?')).toBeInTheDocument()
    expect(screen.getByDisplayValue('커피')).toBeInTheDocument()
  })

  it('확인 화면에서 뒤로 밀면 적던 화면으로 한 단계만', async () => {
    const { user } = open()
    await user.type(box(), TEXT)
    await user.click(screen.getByRole('button', { name: '확인하기' }))
    expect(screen.getByText('이렇게 기록할까요?')).toBeInTheDocument()
    go(-1)
    expect(screen.getByText('오늘 뭐에 썼나요?')).toBeInTheDocument()
    expect(box().value).toBe(TEXT)
  })

  it('저장한 뒤 뒤로 밀어도 같은 내용이 다시 나오지 않는다 (두 번 저장 방지)', async () => {
    const { user } = open()
    await user.type(box(), TEXT)
    await user.click(screen.getByRole('button', { name: '확인하기' }))
    await user.click(screen.getByRole('button', { name: '2건 기록하기' }))
    go(-1)
    expect(box().value).toBe('')
    expect(useLedgerStore.getState().confessions).toHaveLength(2)
  })

  it('확인 화면에서 지운 건 되돌릴 수 있고 순서도 그대로다', async () => {
    const { user } = open()
    await user.type(box(), TEXT)
    await user.click(screen.getByRole('button', { name: '확인하기' }))
    await user.click(screen.getAllByLabelText('삭제')[0])
    expect(screen.queryByDisplayValue('점심')).toBeNull()
    expect(screen.getByRole('status')).toHaveTextContent('점심 9,000원 뺐어요')
    await user.click(screen.getByRole('button', { name: '되돌리기' }))
    const notes = screen.getAllByDisplayValue(/^(점심|커피)$/).map((e) => (e as HTMLInputElement).value)
    expect(notes).toEqual(['점심', '커피'])
  })
})

describe('소비 기록 — 화면 순서와 합계', () => {
  it('적는 칸이 날짜·누가·요약보다 먼저 나온다', () => {
    open()
    for (const after of [screen.getByText('언제 쓴 건가요?'), screen.getByText('이번 달 쓴 돈')])
      expect(
        box().compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
  })

  it('한 달 시작일이 25일이면 달력 합계도 그 기간으로 세고, 기간을 적는다', async () => {
    setMonthStartDay(25)
    const at = (id: string, d: Date, amount: number): Confession => ({
      id,
      memberNo: 1,
      kind: 'variable',
      category: '식비',
      amount,
      note: id,
      createdAt: d.toISOString(),
    })
    const { user } = open([
      at('지난 기간', new Date(2026, 11, 24, 12), 100_000),
      at('이번 기간 첫날', new Date(2026, 11, 25, 12), 20_000),
      at('오늘', new Date(2027, 0, 12, 12), 3_000),
    ])
    await user.click(screen.getByRole('tab', { name: '달력' }))
    const line = screen.getByText(/우리집이 쓴 돈/)
    expect(within(line).getByText('23,000원')).toBeInTheDocument()
    expect(screen.getAllByText(/12월 25일.*1월 24일/).length).toBeGreaterThanOrEqual(2)
  })
})
