import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import MealCalendar from './MealCalendar'
import Recipes from './Recipes'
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

  it('날짜를 누르면 그 줄을 화면 맨 위로 올린다 — 위에 펼친 날이 접혀도 다시 올릴 필요 없게 (2026-12-06)', () => {
    const seen: string[] = []
    const spy = vi.fn(function (this: Element) {
      seen.push(this.id)
    })
    Element.prototype.scrollIntoView = spy
    open()
    const list = screen.getByRole('group', { name: '주별 식단' })
    fireEvent.click(within(list).getByRole('button', { name: /^12\/9 수요일/ }))
    expect(seen).toEqual(['day-2026-12-09'])
    expect(spy).toHaveBeenCalledWith({ block: 'start', behavior: 'smooth' })
  })

  it('레시피: 재료 체크, 요리 모드는 한 단계씩 큰 글씨로 (2026-12-07 A+B안)', () => {
    open()
    const list = within(screen.getByRole('group', { name: '주별 식단' }))
    fireEvent.click(list.getAllByRole('button', { name: /요일/ })[2])
    const first = list.getAllByRole('button', { name: /^요리 시작/ })[0]
    fireEvent.click(first)
    const dlg = within(screen.getByRole('dialog'))
    expect(dlg.getByText(/^1 \/ \d+$/)).toBeInTheDocument()
    fireEvent.click(dlg.getByRole('button', { name: '다음 단계' }))
    expect(dlg.getByText(/^2 \/ \d+$/)).toBeInTheDocument()
    fireEvent.click(dlg.getByRole('button', { name: '요리 모드 닫기' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('폰 목록: 장보는 날마다 남색 띠, 누르면 그 회차 장보기 리스트가 바로 열린다 (2026-12-07 B안)', () => {
    const seen: string[] = []
    Element.prototype.scrollIntoView = vi.fn(function (this: Element) {
      seen.push(this.id)
    })
    open()
    const list = within(screen.getByRole('group', { name: '주별 식단' }))
    expect(list.getAllByRole('button', { name: /장보기 리스트 보기/ })).toHaveLength(8)
    // 목요일 장보기가 일요일까지 덮는다 — 12/6(일)은 1주차 묶음에
    expect(list.getByText(/^1주차 · 11\/30 ~ 12\/6/)).toBeInTheDocument()
    fireEvent.click(
      list.getByRole('button', { name: /^12\/3 목 장보기 리스트 보기 · 목·금·토·일 5끼/ }),
    )
    expect(screen.getByRole('button', { name: /^1-2/ })).toHaveAttribute('aria-pressed', 'true')
    expect(seen).toContain('meal-tabs')
  })

  it('오늘 날짜 따라 이번 주가 맨 위, 지난 주·지난 회차는 맨 아래로 (2026-12-07 결영)', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-07T03:00:00Z')) // 한국 12/7(월) 낮 12시
    try {
      open()
      const heads = within(screen.getByRole('group', { name: '주별 식단' }))
        .getAllByText(/^\d주차 · /)
        .map((el) => el.textContent)
      expect(heads).toEqual([
        '2주차 · 12/7 ~ 12/13',
        '3주차 · 12/14 ~ 12/20',
        '4주차 · 12/21 ~ 12/27',
        '1주차 · 11/30 ~ 12/6지난 식단',
      ])
      fireEvent.click(screen.getByRole('button', { name: '🛒 장보기 리스트' }))
      const chips = screen
        .getAllByRole('button', { name: /^\d-\d/ })
        .map((b) => b.textContent?.slice(0, 3))
      expect(chips).toEqual(['2-1', '2-2', '3-1', '3-2', '4-1', '4-2', '1-1', '1-2'])
      // 오늘(12/7 월) 장보기 회차가 열려 있다
      expect(screen.getByRole('button', { name: /^2-1/ })).toHaveAttribute('aria-pressed', 'true')
    } finally {
      vi.useRealTimers()
    }
  })

  it('장보기 리스트 맨 위에 이 장보기로 만드는 끼니 (2026-12-07 다안)', () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: '🛒 장보기 리스트' }))
    fireEvent.click(screen.getByRole('button', { name: /^1-2/ }))
    expect(screen.getByText('이 장보기로 만드는 5끼')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^1-1/ }))
    expect(screen.getByText('이 장보기로 만드는 3끼')).toBeInTheDocument()
    expect(screen.getByText(/^월 .+ · 화 .+ · 수 .+$/)).toBeInTheDocument()
    // 쿠팡 버튼은 작은 글자로, 읽어 주는 이름은 그대로
    expect(screen.getAllByRole('link', { name: '쿠팡에서 보기' })[0]).toHaveTextContent(/^쿠팡$/)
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

describe('우리집 기준으로 바꾸기 (2026-12-06 결영: 이번 주 집밥을 식단 달력으로 합침)', () => {
  beforeEach(() => localStorage.clear())

  it('어른을 늘리면 장보기 양·값이 우리집 인분대로 바뀌고 예산과 견준다', () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: '우리집 기준 바꾸기' }))
    fireEvent.click(screen.getByRole('button', { name: '어른 늘리기' }))
    fireEvent.click(screen.getByRole('button', { name: '이 기준으로 보기' }))
    expect(screen.getByText(/3.5인분 · 어른 3 · 아이 1/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '🛒 장보기 리스트' }))
    fireEvent.click(screen.getByRole('button', { name: /^1-1/ }))
    // 2.5 → 3.5인분 = 1.4배: 앞다리살 350g 8,300원 → 490g 11,600원
    expect(screen.getByText('490g · 11,600원')).toBeInTheDocument()
    expect(screen.getByText(/한 번 장볼 때 50,000원\(과일 빼고\) → .*넘어요/)).toBeInTheDocument()
  })

  it('못 먹는 재료는 장보기에서 빼고, 들어간 끼니에 표시한다 — 달걀은 계란도', () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: '우리집 기준 바꾸기' }))
    fireEvent.click(screen.getByRole('button', { name: '두부' }))
    fireEvent.click(screen.getByRole('button', { name: '달걀' }))
    fireEvent.click(screen.getByRole('button', { name: '이 기준으로 보기' }))
    const list = screen.getByRole('group', { name: '주별 식단' })
    expect(
      within(list).getAllByText(/달걀 들어가요|두부·달걀 들어가요|달걀·두부 들어가요/).length,
    ).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: '🛒 장보기 리스트' }))
    fireEvent.click(screen.getByRole('button', { name: /^1-1/ }))
    expect(screen.getAllByText('빼요').length).toBeGreaterThan(0)
    // 1-1 장보기 49,800원에서 두부 1,700원을 뺀 값
    expect(screen.getByText(/장보기 48,100원/)).toBeInTheDocument()
  })

  it('예전 「이번 주 집밥」 주소는 식단 달력으로 간다', () => {
    render(
      <MemoryRouter initialEntries={['/recipes']}>
        <Routes>
          <Route path="/recipes" element={<Recipes />} />
          <Route path="/meals" element={<MealCalendar />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByRole('button', { name: '우리집 기준 바꾸기' })).toBeInTheDocument()
  })
})
