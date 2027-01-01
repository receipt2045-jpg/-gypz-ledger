import { beforeEach, describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import Home from './Home'
import { renderScreen, seedStore } from '../test/renderScreen'
import { currentYm, shiftYm } from '../lib/format'

beforeEach(() => localStorage.clear())

describe('홈 — 처음 쓰는 집엔 할 일부터 (2027-01-01 초보자 검수)', () => {
  it('처음엔 접어 두고, 누르면 다 보인다', async () => {
    seedStore({})
    const { user } = renderScreen(<Home />)
    expect(screen.getByLabelText('시작 가이드')).toBeInTheDocument()
    expect(screen.queryByText('최근 6개월 지출·순자산')).toBeNull()
    await user.click(screen.getByRole('button', { name: /칼럼도 보기/ }))
    expect(screen.getByText('최근 6개월 지출·순자산')).toBeInTheDocument()
  })

  it('지난달부터 가계부를 쓴 집은 예전 그대로 다 보인다', () => {
    const item = {
      id: 'a',
      group: 'income' as const,
      category: '주수입',
      member: 1 as const,
      planned: 3_000_000,
      actual: 0,
    }
    seedStore({ ledgers: [{ ym: shiftYm(currentYm(), -1), items: [item], closed: false }] })
    renderScreen(<Home />)
    expect(screen.getByText('최근 6개월 지출·순자산')).toBeInTheDocument()
  })
})
