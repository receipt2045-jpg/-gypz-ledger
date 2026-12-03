import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import MealCalendar from './MealCalendar'
import data from '../lib/mealCalendar-2026-12.json'

const open = () =>
  render(
    <MemoryRouter>
      <MealCalendar />
    </MemoryRouter>,
  )

describe('12월 식단 달력 (2026-11-30)', () => {
  it('28일 달력에 장보는 날 8번(월·목)을 표시한다', () => {
    open()
    // 폰은 주별 목록, PC는 달력 — 둘 다 28일·장보기 8번 (2026-12-02)
    for (const name of ['주별 식단', '달력']) {
      const view = within(screen.getByRole('group', { name }))
      expect(view.getAllByRole('button', { name: /요일/ })).toHaveLength(28)
      // 날짜 칸만 센다 — 오늘이 장보는 날이면 펼친 상세의 '장보는 날 · N회차' 버튼도 걸렸다 (2026-12-03)
      expect(view.getAllByRole('button', { name: /요일.*장보는 날/ })).toHaveLength(8)
    }
    expect(
      data.days
        .filter((d) => d.is_shopping_day)
        .every((d) => d.weekday === '월' || d.weekday === '목'),
    ).toBe(true)
  })

  it('날짜를 누르면 그날 식단·레시피가 나온다 — 폰 목록은 메인 반찬을 크게, 누른 줄 아래에 펼친다', () => {
    open()
    const list = screen.getByRole('group', { name: '주별 식단' })
    fireEvent.click(within(list).getByRole('button', { name: /^12\/2 수요일 삼치구이/ }))
    expect(within(list).getByText('무조개국 · 삼치구이 · 브로콜리무침')).toBeInTheDocument()
    expect(within(list).getByText('만드는 순서')).toBeInTheDocument()
    expect(within(list).getByText('무조개국 · 브로콜리무침')).toBeInTheDocument()
  })

  it('장보기 리스트: 품목마다 쿠팡 파트너스 링크와 대가성 문구', () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: '🛒 장보기 리스트' }))
    fireEvent.click(screen.getByRole('button', { name: /^1-2/ }))
    const s = data.shopping.find((x) => x.id === '1-2')!
    const links = screen.getAllByRole('link', { name: '쿠팡에서 보기' })
    expect(links).toHaveLength(s.items.length + s.fruits.length)
    links.forEach((a) => expect(a.getAttribute('href')).toMatch(/^https:\/\/link\.coupang\.com\//))
    expect(screen.getAllByText(/쿠팡 파트너스 활동의 일환/).length).toBeGreaterThan(0)
  })

  it('아이 별명은 공개 페이지에 없다', () => {
    expect(JSON.stringify(data)).not.toMatch(/찰떡/)
  })
})
