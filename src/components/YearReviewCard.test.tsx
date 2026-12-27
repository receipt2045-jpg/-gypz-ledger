import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import YearReviewCard from './YearReviewCard'
import { newId, writeDone, writeRoom } from '../lib/yearReview'

const Spot = () => {
  const l = useLocation()
  return <p>{l.pathname + JSON.stringify(l.state)}</p>
}
const show = () =>
  render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<YearReviewCard />} />
        <Route path="*" element={<Spot />} />
      </Routes>
    </MemoryRouter>,
  )

describe('홈 부부 연말회고 카드', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 27) })
  })
  afterEach(() => vi.useRealTimers())

  it('처음이면 시작을 권하고, 누르면 연말회고로 간다', () => {
    show()
    fireEvent.click(screen.getByText('부부 연말회고 하기'))
    expect(screen.getByText('/year-review{"from":"home"}')).toBeInTheDocument()
  })
  it('적던 중이면 이어서 하기, 끝냈으면 결산 보기', () => {
    const room = { id: newId(), me: 'w' as const }
    writeRoom(room)
    const { unmount } = show()
    expect(screen.getByText('부부 연말회고 이어서 하기')).toBeInTheDocument()
    unmount()
    writeDone(room)
    show()
    expect(screen.getByText('우리 부부 2026 결산 보기')).toBeInTheDocument()
  })
  it('2027년 2월부터는 안 보인다', () => {
    vi.setSystemTime(new Date(2027, 1, 1))
    show()
    expect(screen.queryByRole('button')).toBeNull()
  })
})
