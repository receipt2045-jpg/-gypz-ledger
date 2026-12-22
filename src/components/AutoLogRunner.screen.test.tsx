import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { AutoLogNotice, AutoLogRunner } from './AutoLogRunner'
import { useAutoLogNotice } from '../lib/autoLogApply'
import { useLedgerStore } from '../lib/store'
import { seedStore } from '../test/renderScreen'
import { fetchAutoLogPending } from '../lib/autoLog'
import { deleteConfession, fetchConfessions, insertConfession } from '../lib/db'
import type { Confession } from '../types'

// '다이소 9,000원 적었어요' 알림을 눌러 들어온 화면 (2026-12-23)

vi.mock('../lib/supabase', () => {
  const b: Record<string, unknown> = {}
  for (const k of ['select', 'update', 'eq', 'in', 'gte', 'limit', 'order']) b[k] = () => b
  b.then = (ok: (r: unknown) => void) => Promise.resolve({ data: [], error: null }).then(ok)
  return { supabase: { from: () => b } }
})
vi.mock('../lib/autoLog', async (orig) => ({
  ...(await orig<typeof import('../lib/autoLog')>()),
  fetchAutoLogPending: vi.fn(async () => []),
}))
vi.mock('../lib/db', async (orig) => ({
  ...(await orig<typeof import('../lib/db')>()),
  insertConfession: vi.fn(async () => {}),
  deleteConfession: vi.fn(async () => {}),
  fetchConfessions: vi.fn(async () => []),
}))

const daiso: Confession = {
  id: 'd1',
  category: '생활용품',
  kind: 'variable',
  amount: 9000,
  note: '다이소',
  createdAt: new Date().toISOString(),
  memberNo: 2,
}

function Where() {
  const { pathname, search } = useLocation()
  return <p data-testid="where">{pathname + search}</p>
}
const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AutoLogRunner />
      <AutoLogNotice />
      <Where />
    </MemoryRouter>,
  )

beforeEach(() => {
  vi.clearAllMocks()
  useAutoLogNotice.getState().clear()
  seedStore({ memberNo: 2, confessions: [daiso] })
  useLedgerStore.setState({ householdId: 'h1' })
})

describe('자동 기록 알림을 눌렀을 때', () => {
  it('그 기록이 위에 뜨고, 주소에서는 지워진다', async () => {
    open('/?auto=d1')
    expect(await screen.findByText('9,000원 · 생활용품')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/))
    expect(useAutoLogNotice.getState().items).toHaveLength(1)
  })

  it('배우자 폰이 먼저 적어 내 화면에 없으면 서버에서 한 번 더 읽는다', async () => {
    useLedgerStore.setState({ confessions: [] })
    vi.mocked(fetchConfessions).mockResolvedValue([daiso])
    open('/?auto=d1')
    expect(await screen.findByText('9,000원 · 생활용품')).toBeInTheDocument()
    expect(useLedgerStore.getState().confessions).toHaveLength(1)
    expect(insertConfession).not.toHaveBeenCalled()
  })

  it('없는 기록이면 아무것도 안 띄운다', async () => {
    open('/?auto=zzz')
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/))
    expect(screen.queryByText(/적었어요/)).not.toBeInTheDocument()
  })

  it('알림 없이 들어오면 확인함만 비운다', async () => {
    open('/')
    await waitFor(() => expect(fetchAutoLogPending).toHaveBeenCalled())
    expect(screen.queryByText(/적었어요/)).not.toBeInTheDocument()
  })

  it('되돌리기 — 가계부와 서버에서 지운다', async () => {
    open('/?auto=d1')
    await userEvent.click(await screen.findByRole('button', { name: '다이소 되돌리기' }))
    expect(useLedgerStore.getState().confessions).toHaveLength(0)
    expect(deleteConfession).toHaveBeenCalledWith('d1')
    expect(screen.getByText('다이소 9,000원 · 되돌렸어요')).toBeInTheDocument()
  })

  it('알림의 [수정]으로 들어오면 고치는 칸이 바로 열려 있다', async () => {
    open('/?auto=d1&edit=1')
    expect(await screen.findByLabelText('금액')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '다이소 수정' }))
    expect(screen.queryByLabelText('금액')).not.toBeInTheDocument()
  })

  it('수정 — 카테고리와 금액을 그 자리에서 고친다', async () => {
    open('/?auto=d1')
    await userEvent.click(await screen.findByRole('button', { name: '다이소 수정' }))
    await userEvent.selectOptions(screen.getByLabelText('카테고리'), 'fixed:구독')
    const amount = screen.getByLabelText('금액')
    await userEvent.clear(amount)
    await userEvent.type(amount, '8000{Enter}')
    expect(useLedgerStore.getState().confessions[0]).toMatchObject({
      kind: 'fixed',
      category: '구독',
      amount: 8000,
    })
    expect(screen.getByText('8,000원 · 구독')).toBeInTheDocument()
  })
})
