import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useNavigate } from 'react-router-dom'
import Checkup from './Checkup'
import { savedItems, seedStore, TEST_YM } from '../test/renderScreen'
import { useLedgerStore } from '../lib/store'
import type { BudgetItem } from '../types'

// 정산 — 뒤로 밀면 한 단계, 적던 금액은 이어서 (2027-01-02 점검)
afterEach(() => useLedgerStore.setState({ guest: false }))

const pay: BudgetItem = {
  id: 'a',
  group: 'income',
  category: '주수입',
  member: 2,
  planned: 3_000_000,
  actual: 3_000_000,
}
const seed = (items = [pay]) => {
  seedStore({ ledgers: [{ ym: TEST_YM, items, closed: false, settledMembers: [] }] })
  useLedgerStore.setState({ guest: true })
}
let go: (n: number) => void = () => {}
function Nav() {
  const navigate = useNavigate()
  go = (n) => act(() => navigate(n))
  return null
}
function open() {
  const user = userEvent.setup()
  const shown = render(
    <MemoryRouter
      initialEntries={['/', { pathname: '/checkup', state: { mode: 'settle', ym: TEST_YM } }]}
    >
      <Nav />
      <Checkup />
    </MemoryRouter>,
  )
  return { user, ...shown }
}
const next = () => screen.getByRole('button', { name: '다음' })

async function typed() {
  const first = open()
  await first.user.click(screen.getByRole('button', { name: /아내/ }))
  const input = screen.getByDisplayValue('3,000,000')
  await first.user.clear(input)
  await first.user.type(input, '3100000')
  await first.user.click(next())
  return first
}

describe('정산 — 적다 만 것 이어서', () => {
  it('나갔다 오면 하던 단계부터, 적은 금액 그대로', async () => {
    seed()
    ;(await typed()).unmount()
    open()
    expect(screen.getByText('적던 데서 이어서 해요')).toBeInTheDocument()
    go(-1)
    expect(screen.getByDisplayValue('3,100,000')).toBeInTheDocument()
    expect(savedItems()[0].actual).toBe(3_000_000) // 저장은 끝낼 때만
  })

  it('뒤로 밀면 한 단계씩, 화면 안 뒤로 버튼과 섞어 눌러도 어긋나지 않는다', async () => {
    seed()
    const { user } = await typed()
    await user.click(next())
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('고정지출')
    await user.click(screen.getByLabelText('뒤로'))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('저축')
    go(-1)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('수입')
    go(-1)
    expect(screen.getByRole('button', { name: /아내/ })).toBeInTheDocument()
  })

  it('그사이 저장된 내용이 바뀌었으면 옛 내용을 이어 붙이지 않는다', async () => {
    seed()
    ;(await typed()).unmount()
    seed([{ ...pay, actual: 2_500_000 }])
    const { user } = open()
    expect(screen.queryByText('적던 데서 이어서 해요')).toBeNull()
    await user.click(screen.getByRole('button', { name: /아내/ }))
    expect(screen.getByDisplayValue('2,500,000')).toBeInTheDocument()
  })

  it('처음부터를 누르면 저장돼 있던 금액으로 다시 시작한다', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    seed()
    ;(await typed()).unmount()
    const { user } = open()
    await user.click(screen.getByRole('button', { name: '처음부터' }))
    await user.click(screen.getByRole('button', { name: /아내/ }))
    expect(screen.getByDisplayValue('3,000,000')).toBeInTheDocument()
  })

  it('없는 단계가 적힌 옛 내용은 무시한다', async () => {
    seed()
    ;(await typed()).unmount()
    const key = 'moabuli.draft.checkup.settle'
    const raw = JSON.parse(sessionStorage.getItem(key)!)
    raw.data.step = 99
    sessionStorage.setItem(key, JSON.stringify(raw))
    open()
    expect(screen.getByRole('button', { name: /아내/ })).toBeInTheDocument()
  })
})
