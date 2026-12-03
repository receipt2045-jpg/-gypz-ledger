import { describe, expect, it } from 'vitest'
import { act, screen } from '@testing-library/react'
import Checkup from './Checkup'
import Yearly from './Yearly'
import { renderScreen, savedItems, seedStore, TEST_YM } from '../test/renderScreen'
import { useLedgerStore } from '../lib/store'
import { LOAN_CATEGORY, loanAmountsRespectingDeletes } from '../lib/loan'
import type { BudgetItem } from '../types'

// 2026-12-03 정산 점검 — '정하실 것'으로 남겼다가 바로 고친 네 가지

const row = (
  id: string,
  group: BudgetItem['group'],
  category: string,
  planned: number,
  actual: number,
  member: 1 | 2 = 2,
): BudgetItem => ({ id, group, category, member, planned, actual })

describe('정산 점검 2 (2026-12-03)', () => {
  it('지운 대출 상환 칸은 저장된 달에 다시 넣지 않는다 — 이 달에 새로 켠 대출은 넣는다', () => {
    const amounts = new Map<1 | 2, number>([
      [1, 500_000],
      [2, 300_000],
    ])
    const loan = (m: 1 | 2) => row(`l${m}`, 'fixed', LOAN_CATEGORY, 1, 1, m)
    const ledgers = [
      { ym: '2026-07', items: [loan(1), row('x', 'income', '주수입', 1, 1)] },
      { ym: TEST_YM, items: [row('x', 'income', '주수입', 1, 1)] },
    ]
    const out = loanAmountsRespectingDeletes(amounts, ledgers, TEST_YM)
    expect(out.has(1)).toBe(false) // 지난달엔 있었는데 이 달에 지움
    expect(out.get(2)).toBe(300_000) // 지난달에도 없었음 — 새로 켠 대출
    // 아직 저장 안 된 달은 그대로
    expect(loanAmountsRespectingDeletes(amounts, ledgers, '2026-09')).toBe(amounts)
  })

  it('한 사람만 정산을 끝내면 남는 돈 예상치에 배우자 몫을 계획값으로 넣는다', async () => {
    seedStore({
      ledgers: [
        {
          ym: TEST_YM,
          items: [
            row('w', 'income', '주수입', 3_000_000, 0, 2),
            row('h', 'income', '주수입', 2_000_000, 0, 1),
            row('f', 'fixed', '통신비', 500_000, 0, 1),
          ],
          closed: false,
          settledMembers: [],
        },
      ],
    })
    const { user } = renderScreen(<Checkup />)
    await user.click(screen.getByRole('button', { name: /아내/ }))
    for (let i = 0; i < 3; i++) await user.click(screen.getByRole('button', { name: '다음' }))
    await user.click(screen.getByRole('button', { name: '정산 완료하기' }))
    await screen.findByText(/정산 전 예상치/)
    // 300만 + 남편 200만 − 남편 통신비 50만 (예전엔 남편 칸이 0이라 300만)
    expect(screen.getByText('4,500,000원')).toBeInTheDocument()
  })

  it('카테고리가 하나도 없는 그룹에서도 항목 추가가 된다 (기타로 시작)', async () => {
    seedStore({
      ledgers: [
        {
          ym: TEST_YM,
          items: [row('a', 'income', '주수입', 1_000_000, 0)],
          closed: false,
          settledMembers: [],
        },
      ],
    })
    const cats = useLedgerStore.getState().categories
    useLedgerStore.setState({ categories: { ...cats, income: [] } })
    const { user } = renderScreen(<Checkup />)
    await user.click(screen.getByRole('button', { name: /아내/ }))
    await user.click(screen.getByRole('button', { name: /항목 추가/ }))
    await user.click(screen.getByRole('button', { name: '추가' }))
    // 추가 폼이 닫히고 '기타' 줄이 생겼다
    expect(screen.queryByRole('button', { name: '추가' })).not.toBeInTheDocument()
    expect(screen.getByText('기타')).toBeInTheDocument()
  })

  it('소비 기록이 늦게 도착해도 손대지 않은 변동지출 칸을 채운다', async () => {
    seedStore({
      ledgers: [
        {
          ym: TEST_YM,
          items: [
            row('a', 'income', '주수입', 1_000_000, 0),
            row('v', 'variable', '식비', 300_000, 0),
          ],
          closed: false,
          settledMembers: [],
        },
      ],
    })
    const { user } = renderScreen(<Checkup />)
    await user.click(screen.getByRole('button', { name: /아내/ }))
    act(() => {
      useLedgerStore.setState({
        confessions: [
          {
            id: 'c1',
            memberNo: 2,
            category: '식비',
            kind: 'variable',
            amount: 120_000,
            createdAt: '2026-08-10T03:00:00.000Z',
          },
        ],
      })
    })
    for (let i = 0; i < 3; i++) await user.click(screen.getByRole('button', { name: '다음' }))
    await user.click(screen.getByRole('button', { name: '정산 완료하기' }))
    await screen.findByText(/정산 완료/)
    expect(savedItems().find((x) => x.id === 'v')?.actual).toBe(120_000)
  })

  it('연간 표 — 한 사람만 실제값을 넣은 달에도 배우자 소비 기록을 더한다', () => {
    seedStore({
      ledgers: [
        {
          ym: TEST_YM,
          items: [
            row('h', 'variable', '식비', 0, 100_000, 1),
            row('w', 'variable', '식비', 0, 0, 2),
          ],
          closed: false,
          settledMembers: [1],
        },
      ],
      confessions: [
        {
          id: 'c1',
          memberNo: 2,
          category: '식비',
          kind: 'variable',
          amount: 50_000,
          createdAt: '2026-08-10T03:00:00.000Z',
        },
      ],
    })
    renderScreen(<Yearly />)
    // 표는 만원 단위 — 식비 줄 8월 칸이 15 (예전엔 남편 10만만 잡혀 10)
    const food = screen.getByText('식비').closest('tr')!
    expect(food.querySelectorAll('td')[8].textContent).toBe('15')
  })
})
