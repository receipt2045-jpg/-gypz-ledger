import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import Checkup from './Checkup'
import { renderScreen, savedAssets, savedItems, seedStore, TEST_YM } from '../test/renderScreen'
import { useLedgerStore } from '../lib/store'
import type { BudgetItem, MonthlyLedger } from '../types'

// 2026-12-03 정산 기능 점검에서 찾은 것들 — 고친 뒤 다시 깨지지 않게

const row = (
  id: string,
  group: BudgetItem['group'],
  category: string,
  planned: number,
  actual: number,
): BudgetItem => ({ id, group, category, member: 2, planned, actual })

const july = (items: BudgetItem[], extra: Partial<MonthlyLedger> = {}): MonthlyLedger => ({
  ym: '2026-07',
  items,
  closed: true,
  settledMembers: [1, 2],
  ...extra,
})

function openBudget() {
  const user = userEvent.setup()
  render(
    <MemoryRouter
      initialEntries={[{ pathname: '/checkup', state: { mode: 'budget', ym: TEST_YM } }]}
    >
      <Checkup />
    </MemoryRouter>,
  )
  return user
}

describe('정산 점검 (2026-12-03)', () => {
  it('지난달과 같아요 — 같은 이름 칸 두 줄은 각자 제 금액을 받는다', async () => {
    seedStore({
      ledgers: [
        july([
          row('p1', 'income', '부수입', 200_000, 200_000),
          row('p2', 'income', '부수입', 50_000, 50_000),
        ]),
        {
          ym: TEST_YM,
          items: [row('a', 'income', '부수입', 0, 0), row('b', 'income', '부수입', 0, 0)],
          closed: false,
          settledMembers: [],
        },
      ],
    })
    const { user } = renderScreen(<Checkup />)
    await user.click(screen.getByRole('button', { name: /아내/ }))
    await user.click(screen.getByRole('button', { name: '지난달과 같아요' }))
    await user.click(screen.getByLabelText('뒤로'))
    expect(screen.getByDisplayValue('200,000')).toBeInTheDocument()
    expect(screen.getByDisplayValue('50,000')).toBeInTheDocument()
  })

  it('지난달과 같아요 — 지난달에 없던 칸이 비어 있으면 넘어가지 않고 그 단계에 머문다', async () => {
    seedStore({
      ledgers: [
        july([row('p1', 'income', '주수입', 3_000_000, 3_000_000)]),
        {
          ym: TEST_YM,
          items: [row('a', 'income', '주수입', 0, 0), row('b', 'income', '상여', 0, 0)],
          closed: false,
          settledMembers: [],
        },
      ],
    })
    const { user } = renderScreen(<Checkup />)
    await user.click(screen.getByRole('button', { name: /아내/ }))
    await user.click(screen.getByRole('button', { name: '지난달과 같아요' }))
    // 아직 수입 단계 — 주수입은 채워졌고, 상여 칸이 비어 있다
    expect(screen.getByDisplayValue('3,000,000')).toBeInTheDocument()
    expect(screen.getByText('상여')).toBeInTheDocument()
  })

  it('예산 — 지난달 정산 중에 넣은 칸(계획 0·실제 20만)이 지난달과 같아요로 0이 되지 않는다', async () => {
    seedStore({
      ledgers: [
        july([
          row('p1', 'income', '주수입', 3_000_000, 3_000_000),
          row('p2', 'income', '부수입', 0, 200_000),
        ]),
      ],
    })
    const user = openBudget()
    await user.click(screen.getByRole('button', { name: /아내/ }))
    await user.click(screen.getByRole('button', { name: '지난달과 같아요' }))
    await user.click(screen.getByLabelText('뒤로'))
    expect(screen.getByDisplayValue('200,000')).toBeInTheDocument()
  })

  it('예산 — 고친 계획이 저장되고, 지난달에서 이어 온 실제값은 비워서 정산이 새 예산으로 시작한다', async () => {
    seedStore({ ledgers: [july([row('p1', 'income', '주수입', 3_000_000, 3_500_000)])] })
    const user = openBudget()
    await user.click(screen.getByRole('button', { name: /아내/ }))
    const input = screen.getByDisplayValue('3,500,000')
    await user.clear(input)
    await user.type(input, '4000000')
    await user.tab()
    for (let i = 0; i < 3; i++) await user.click(screen.getByRole('button', { name: '다음' }))
    await user.click(screen.getByRole('button', { name: '예산 세우기 완료' }))
    // 완료 화면 '계획 수입'이 고친 400만 (예전엔 지난달 실제 350만)
    expect((await screen.findAllByText('4,000,000원')).length).toBeGreaterThan(0)
    expect(screen.queryByText('3,500,000원')).not.toBeInTheDocument()
    const income = savedItems().find((x) => x.category === '주수입')
    expect(income).toMatchObject({ planned: 4_000_000, actual: 0 })
  })

  it('정산 — 같은 이름 변동지출 두 줄이면 소비 기록 합계는 첫 줄에만', async () => {
    seedStore({
      ledgers: [
        july([
          row('p1', 'income', '주수입', 3_000_000, 3_000_000),
          row('v1', 'variable', '식비', 300_000, 300_000),
          row('v2', 'variable', '식비', 100_000, 100_000),
        ]),
      ],
      confessions: [
        {
          id: 'c1',
          memberNo: 2,
          category: '식비',
          kind: 'variable',
          amount: 250_000,
          createdAt: '2026-08-10T03:00:00.000Z',
        },
      ],
    })
    const { user } = renderScreen(<Checkup />)
    await user.click(screen.getByRole('button', { name: /아내/ }))
    for (let i = 0; i < 3; i++) await user.click(screen.getByRole('button', { name: '다음' }))
    await user.click(screen.getByRole('button', { name: '정산 완료하기' }))
    await screen.findByText(/정산 완료/)
    const food = savedItems()
      .filter((x) => x.group === 'variable')
      .map((x) => x.actual)
    expect(food.reduce((a, b) => a + b, 0)).toBe(250_000)
  })

  it('정산 — 새 달을 처음 정산해도 공동통장 넣는 돈이 남는다', async () => {
    seedStore({
      ledgers: [
        july(
          [
            row('p1', 'income', '주수입', 3_000_000, 3_000_000),
            row('p3', 'variable', '식비', 300_000, 300_000),
          ],
          { contributions: { 1: 1_000_000, 2: 1_000_000 } },
        ),
      ],
    })
    const { user } = renderScreen(<Checkup />)
    await user.click(screen.getByRole('button', { name: /둘 다 제가/ }))
    for (let i = 0; i < 3; i++) await user.click(screen.getByRole('button', { name: '다음' }))
    await user.click(screen.getByRole('button', { name: '정산 완료하기' }))
    await screen.findByText(/정산 완료/)
    const aug = useLedgerStore.getState().ledgers.find((x) => x.ym === TEST_YM)
    expect(aug?.contributions).toEqual({ 1: 1_000_000, 2: 1_000_000 })
  })

  it('정산 완료가 화면을 연 뒤 바뀐 이 달 자산을 옛 값으로 되돌리지 않는다', async () => {
    seedStore({
      ledgers: [
        {
          ym: TEST_YM,
          items: [row('a', 'income', '주수입', 1, 1)],
          closed: false,
          settledMembers: [],
        },
      ],
      snapshots: [
        {
          ym: TEST_YM,
          items: [{ id: 's1', kind: 'asset', name: '통장', amount: 100, group: 'cash' } as never],
        },
      ],
    })
    const { user } = renderScreen(<Checkup />)
    // 배우자가 자산 탭에서 고친 것
    useLedgerStore.getState().saveSnapshot({
      ym: TEST_YM,
      items: [{ id: 's1', kind: 'asset', name: '통장', amount: 999, group: 'cash' } as never],
    })
    await user.click(screen.getByRole('button', { name: /아내/ }))
    for (let i = 0; i < 3; i++) await user.click(screen.getByRole('button', { name: '다음' }))
    await user.click(screen.getByRole('button', { name: '정산 완료하기' }))
    await screen.findByText(/정산 완료/)
    expect(savedAssets()[0]).toMatchObject({ amount: 999 })
  })
})
