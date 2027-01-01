import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import RecipeLink from './RecipeLink'

const show = (variant?: 'nudge') =>
  render(
    <MemoryRouter>
      <RecipeLink variant={variant} />
    </MemoryRouter>,
  )

describe('집밥 입구 — 끝난 식단은 권하지 않는다 (2027-01-02 점검)', () => {
  afterEach(() => vi.useRealTimers())

  it('12월 27일까지만 가계부에 식단 달력 카드가 보인다', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-27T20:00:00+09:00') })
    const { unmount } = show()
    expect(screen.getByText('집밥 식단 달력')).toBeInTheDocument()
    unmount()
    vi.setSystemTime(new Date('2026-12-28T09:00:00+09:00'))
    show()
    expect(screen.queryByText('집밥 식단 달력')).toBeNull()
  })

  it('식비를 적은 뒤엔 끝난 식단 대신 레시피를 권한다', () => {
    show('nudge')
    expect(screen.getByText('집밥 레시피 보고 식비 아끼기')).toBeInTheDocument()
  })
})
