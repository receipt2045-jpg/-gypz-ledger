import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { FilterSummary } from './ConfessTable'
import type { Confession } from '../types'

const row = (id: string, day: string, amount: number): Confession =>
  ({
    id,
    memberNo: 1,
    category: '육아',
    kind: 'variable',
    amount,
    createdAt: new Date(`${day}T12:00:00`).toISOString(),
  }) as Confession

describe('고른 기록 합계 — 이번 달만 (2026-11-30 결영 제보)', () => {
  const rows = [
    row('a', '2026-12-02', 10000),
    row('b', '2026-12-01', 5000),
    row('c', '2026-11-28', 30000),
  ]

  it('month를 주면 그 달 기록만 세고, 뺀 건수를 알려 준다', () => {
    render(<FilterSummary rows={rows} month="2026-12" onClear={() => {}} />)
    expect(screen.getByText(/12월 고른 기록/)).toBeInTheDocument()
    expect(screen.getByText('2건')).toBeInTheDocument()
    expect(screen.getByText('15,000원')).toBeInTheDocument()
    expect(screen.getByText(/이전 달 1건은 빼고 셌어요/)).toBeInTheDocument()
  })

  it('month가 없으면 보이는 기록 전부 (달마다 보는 화면)', () => {
    render(<FilterSummary rows={rows} onClear={() => {}} />)
    expect(screen.getByText('3건')).toBeInTheDocument()
    expect(screen.getByText('45,000원')).toBeInTheDocument()
  })
})
