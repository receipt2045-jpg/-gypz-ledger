import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import Budget from './Budget'
import { savedItems, seedStore, TEST_YM } from '../test/renderScreen'
import { useLedgerStore } from '../lib/store'

// 예산 — 저장 안 하고 나갔다 와도 적던 금액부터 (2027-01-02 점검)
afterEach(() => useLedgerStore.setState({ guest: false }))

function open() {
  const user = userEvent.setup()
  const shown = render(
    <MemoryRouter initialEntries={[{ pathname: '/budget', state: { ym: TEST_YM } }]}>
      <Budget />
    </MemoryRouter>,
  )
  return { user, ...shown }
}
const DRAFTS = () => Object.keys(sessionStorage).filter((k) => k.startsWith('moabuli.draft.'))

describe('예산 — 적다 만 것 이어서', () => {
  it('처음 예산 두 가지: 적던 단계와 금액이 남고, 저장하면 지운다', async () => {
    seedStore({ memberNo: 1 })
    useLedgerStore.setState({ guest: true })
    const first = open()
    await first.user.type(screen.getAllByLabelText(/한 달 수입/, { selector: 'input' })[0], '300')
    await first.user.click(screen.getByRole('button', { name: '다음' }))
    first.unmount()

    const { user } = open()
    await user.type(screen.getByLabelText('한 달 생활비'), '120')
    await user.click(screen.getByRole('button', { name: '다음' }))
    await user.click(screen.getByRole('button', { name: '이대로 예산 저장' }))
    expect(savedItems().map((it) => it.planned)).toEqual([3_000_000, 1_200_000])
    expect(DRAFTS()).toEqual([])
  })

  it('예산표: 고치던 금액이 남고 저장 전이라고 알려 주며, 되돌릴 수 있다', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    seedStore({
      memberNo: 1,
      ledgers: [
        {
          ym: TEST_YM,
          items: [
            { id: 'a', group: 'income', category: '주수입', member: 1, planned: 4_000_000, actual: 0 },
          ],
          closed: false,
          settledMembers: [],
        },
      ],
    })
    useLedgerStore.setState({ guest: true })
    const first = open()
    await first.user.click(screen.getByRole('button', { name: /남편 들어오는 돈/ }))
    const input = screen.getByDisplayValue('4,000,000')
    await first.user.clear(input)
    await first.user.type(input, '4500000')
    expect(DRAFTS()).toHaveLength(1)
    first.unmount()

    const { user } = open()
    expect(screen.getByText(/아직 저장 전이에요/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '되돌리기' }))
    expect(screen.queryByText(/아직 저장 전이에요/)).toBeNull()
    expect(DRAFTS()).toEqual([])
    expect(savedItems()[0].planned).toBe(4_000_000)
  })
})
