import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import Checkup from './Checkup'
import { renderScreen, seedStore, TEST_YM } from '../test/renderScreen'
import type { BudgetItem } from '../types'

const row = (id: string, category: string, planned: number, actual: number): BudgetItem => ({
  id,
  group: 'income',
  category,
  member: 2,
  planned,
  actual,
})

// 2026-12-02 사용자 제보: "정산하기에 지난달과 같다고 눌러도 전월 금액이 안 불러와지고 0원으로 떠요"
// 버튼이 '다음'과 똑같이 넘어가기만 했다.
describe('정산 — 지난달과 같아요', () => {
  it('지난달 정산 금액을 이번 달 칸에 채우고, 지난달에만 있던 칸도 가져온다', async () => {
    seedStore({
      ledgers: [
        {
          ym: '2026-07',
          items: [row('p1', '주수입', 3_000_000, 3_200_000), row('p2', '부수입', 150_000, 150_000)],
          closed: true,
          settledMembers: [2],
        },
        {
          ym: TEST_YM,
          items: [row('a', '주수입', 3_000_000, 0)],
          closed: false,
          settledMembers: [],
        },
      ],
    })
    const { user } = renderScreen(<Checkup />)
    await user.click(screen.getByRole('button', { name: /아내/ }))
    await user.click(screen.getByRole('button', { name: '지난달과 같아요' }))
    // 다음 단계로 넘어갔다가 돌아와서 수입 칸을 본다
    await user.click(screen.getByLabelText('뒤로'))
    expect(screen.getByDisplayValue('3,200,000')).toBeInTheDocument()
    expect(screen.getByDisplayValue('150,000')).toBeInTheDocument()
  })
})
