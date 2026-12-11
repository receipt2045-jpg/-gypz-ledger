import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import Budget from './Budget'
import { savedItems, seedStore, TEST_YM } from '../test/renderScreen'
import { useLedgerStore } from '../lib/store'
import { quickBudgetItems } from '../components/QuickBudget'

function open() {
  const user = userEvent.setup()
  render(
    <MemoryRouter initialEntries={[{ pathname: '/budget', state: { ym: TEST_YM } }]}>
      <Budget />
    </MemoryRouter>,
  )
  return user
}

describe('처음 예산은 두 가지만 (2026-12-12)', () => {
  it('월급·생활비만 답하면 남는 돈을 보여 주고, 저장하면 표에 채워진다', async () => {
    seedStore({ memberNo: 1 })
    const user = open()
    expect(screen.getByText(/들어오는 돈은/)).toBeInTheDocument()
    await user.type(screen.getAllByLabelText(/한 달 수입/, { selector: 'input' })[0], '300')
    await user.click(screen.getByRole('button', { name: '다음' }))
    await user.type(screen.getByLabelText('한 달 생활비'), '120')
    await user.click(screen.getByRole('button', { name: '다음' }))
    expect(screen.getByText(/남아요/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '이대로 예산 저장' }))

    const items = savedItems()
    expect(items.map((it) => [it.group, it.category, it.planned, !!it.shared])).toEqual([
      ['income', '주수입', 3_000_000, false],
      ['variable', '생활비', 1_200_000, true],
    ])
    // 공동통장으로 보낼 돈 = 생활비 (혼자 벌면 그 사람이 다)
    const ledger = useLedgerStore.getState().ledgers.find((l) => l.ym === TEST_YM)!
    expect(ledger.contributions).toEqual({ 1: 1_200_000, 2: 0 })
    expect(useLedgerStore.getState().categories.variable).toContain('생활비')
    expect(screen.getByText(/예산을 저장했어요/)).toBeInTheDocument()
  })

  it('표로 직접 쓰겠다고 하면 예전 표', async () => {
    seedStore({ memberNo: 1 })
    const user = open()
    await user.click(screen.getByRole('button', { name: '표로 직접 나눠 쓸게요' }))
    expect(screen.getByText('아직 정하지 않은 돈')).toBeInTheDocument()
  })

  it('예산을 세운 적 있는 집은 처음부터 표', () => {
    seedStore({
      memberNo: 1,
      ledgers: [
        {
          ym: '2020-01',
          closed: true,
          settledMembers: [],
          items: [
            { id: 'a', group: 'income', category: '주수입', member: 1, planned: 1, actual: 0 },
          ],
        },
      ],
    })
    open()
    expect(screen.queryByText(/들어오는 돈은/)).not.toBeInTheDocument()
  })

  it('맞벌이면 공동통장 몫은 월급 비율로', () => {
    const { con } = quickBudgetItems(3_000_000, 2_000_000, 1_000_000)
    expect(con).toEqual({ 1: 600_000, 2: 400_000 })
  })
})
