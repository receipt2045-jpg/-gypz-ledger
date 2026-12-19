import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, screen } from '@testing-library/react'
import Confess from './Confess'
import { renderScreen, seedStore } from '../test/renderScreen'
import { useLedgerStore } from '../lib/store'
import { fetchAutoLogPending, settleAutoLog } from '../lib/autoLog'

const yesterday = (() => {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  d.setHours(12, 0, 0, 0)
  return d
})()

vi.mock('../lib/autoLog', async (orig) => ({
  ...(await orig<typeof import('../lib/autoLog')>()),
  fetchAutoLogPending: vi.fn(),
  settleAutoLog: vi.fn(async () => {}),
}))

const PENDING = [
  {
    id: 'a1',
    memberNo: 2 as const,
    amount: 12_500,
    merchant: '스타벅스',
    hint: '카페',
    pay: 'KB국민카드',
    paidAt: yesterday.toISOString(),
  },
  {
    id: 'a2',
    memberNo: 2 as const,
    amount: 32_000,
    merchant: '대왕마트',
    hint: '식비',
    pay: '현대카드',
    paidAt: yesterday.toISOString(),
  },
]

/** 확인함을 읽게 가구 번호를 넣고 그린 뒤, 저장이 서버로 안 가게 다시 비운다 */
async function renderWithInbox(memberNo: 1 | 2) {
  seedStore({ memberNo, confessions: [] })
  useLedgerStore.setState({ householdId: 'h1' })
  const r = renderScreen(<Confess />)
  expect(await screen.findByText(/결제 알림 2건이 왔어요/)).toBeInTheDocument()
  act(() => useLedgerStore.setState({ householdId: null }))
  return r
}

describe('결제 알림 자동 기록 (2026-12-19)', () => {
  beforeEach(() => {
    vi.mocked(fetchAutoLogPending).mockResolvedValue(PENDING)
    vi.mocked(settleAutoLog).mockClear()
  })

  it('알림으로 온 결제를 확인하고 기록하면, 그 사람 지출로 그 날짜에 적히고 확인함에서 빠진다', async () => {
    const { user } = await renderWithInbox(1)
    expect(screen.getByText(/스타벅스 12,500원 · 대왕마트 32,000원/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '확인하고 기록하기' }))
    expect(await screen.findByText('이렇게 기록할까요?')).toBeInTheDocument()
    expect(screen.getByDisplayValue('스타벅스')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '2건 기록하기' }))
    const saved = useLedgerStore.getState().confessions
    expect(saved).toHaveLength(2)
    // 남편이 앱을 열었어도 아내 키로 온 알림은 아내 지출·아내 카드
    expect(saved.every((c) => c.memberNo === 2 && c.cardOwner === 2)).toBe(true)
    expect(saved.map((c) => new Date(c.createdAt).toLocaleDateString('sv-SE'))).toEqual([
      yesterday.toLocaleDateString('sv-SE'),
      yesterday.toLocaleDateString('sv-SE'),
    ])
    expect(settleAutoLog).toHaveBeenCalledWith(['a1', 'a2'], 'done')
  })

  it('안 적을래요를 누르면 기록 없이 확인함에서 치운다', async () => {
    const { user } = await renderWithInbox(2)
    await user.click(screen.getByRole('button', { name: '안 적을래요' }))
    expect(settleAutoLog).toHaveBeenCalledWith(['a1', 'a2'], 'dismissed')
    expect(screen.queryByText(/결제 알림 2건이 왔어요/)).not.toBeInTheDocument()
    expect(useLedgerStore.getState().confessions).toHaveLength(0)
  })

  it('이미 손으로 적어 둔 결제면 확인 화면 없이 치운다', async () => {
    const { user } = await renderWithInbox(2)
    act(() =>
      useLedgerStore.setState({
        confessions: PENDING.map((p) => ({
          id: `c-${p.id}`,
          memberNo: 2,
          category: '기타',
          kind: 'variable',
          amount: p.amount,
          note: p.merchant,
          createdAt: p.paidAt,
        })),
      }),
    )
    await user.click(screen.getByRole('button', { name: '확인하고 기록하기' }))
    expect(await screen.findByText('알림으로 온 결제는 이미 다 적혀 있어요')).toBeInTheDocument()
    expect(settleAutoLog).toHaveBeenCalledWith(['a1', 'a2'], 'done')
  })
})
