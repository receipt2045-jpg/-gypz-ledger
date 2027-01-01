import { describe, expect, it } from 'vitest'
import data from './mealCalendar-2026-12.json'
import { MEALS_LAST_DAY, mealsOver } from './mealsEnd'

describe('식단 달력 끝난 날', () => {
  it('식단 마지막 날과 같다', () => {
    expect(MEALS_LAST_DAY).toBe(data.days[data.days.length - 1].date)
  })

  it('마지막 날 밤까지는 진행 중, 다음 날 0시(한국)부터 끝', () => {
    expect(mealsOver(Date.parse('2026-12-27T23:59:00+09:00'))).toBe(false)
    expect(mealsOver(Date.parse('2026-12-28T00:00:00+09:00'))).toBe(true)
  })
})
