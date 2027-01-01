import { describe, expect, it, vi } from 'vitest'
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
  it('지운 대출 상환 칸은 그 달은 물론 다음 달에도 다시 넣지 않는다 — 처음 켠 대출은 넣는다', () => {
    const amounts = new Map<1 | 2, number>([
      [1, 500_000],
      [2, 300_000],
    ])
    const loan = (m: 1 | 2) => row('l' + m, 'fixed', LOAN_CATEGORY, 1, 1, m)
    const pay = row('x', 'income', '주수입', 1, 1)
    const ledgers = [
      { ym: '2026-07', items: [loan(1), pay] },
      { ym: TEST_YM, items: [pay] }, // 8월에 남편 대출 칸을 지우고 저장
    ]
    const aug = loanAmountsRespectingDeletes(amounts, ledgers, TEST_YM)
    expect(aug.has(1)).toBe(false)
    expect(aug.get(2)).toBe(300_000) // 아내 대출은 한 번도 칸이 없었다 — 새로 켠 것
    // 9월·10월(아직 저장 전)에도 되살아나지 않는다
    expect(loanAmountsRespectingDeletes(amounts, ledgers, '2026-09').has(1)).toBe(false)
    const withSep = [...ledgers, { ym: '2026-09', items: [pay] }]
    expect(loanAmountsRespectingDeletes(amounts, withSep, '2026-10').has(1)).toBe(false)
    // 항목 추가로 다시 넣고 저장하면 그 뒤로는 다시 이어진다
    const readded = [...withSep, { ym: '2026-10', items: [pay, loan(1)] }]
    expect(loanAmountsRespectingDeletes(amounts, readded, '2026-11').get(1)).toBe(500_000)
    // 지우기 전(7월)은 그대로
    expect(loanAmountsRespectingDeletes(amounts, ledgers, '2026-07').get(1)).toBe(500_000)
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
    // 연간 화면은 올해로 열린다 — 2026년에 연 것으로
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 8, 20) })
    renderScreen(<Yearly />)
    vi.useRealTimers()
    // 표는 만원 단위 — 식비 줄 8월 칸이 15 (예전엔 남편 10만만 잡혀 10)
    const food = screen.getByText('식비').closest('tr')!
    expect(food.querySelectorAll('td')[8].textContent).toBe('15')
  })
})
