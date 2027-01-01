/**
 * 식단 달력이 끝나는 날 — lib/mealCalendar-2026-12.json의 마지막 날과 같다(mealsEnd.test.ts가 본다).
 * 이날이 지나면 가계부에서 '식단 달력' 카드를 내린다. 새 달 식단을 올리면 여기도 바꾼다 (2027-01-02 점검).
 */
export const MEALS_LAST_DAY = '2026-12-27'

/** 오늘(한국 날짜)이 마지막 날을 지났는지 */
export const mealsOver = (now = Date.now()): boolean =>
  new Date(now + 9 * 3_600_000).toISOString().slice(0, 10) > MEALS_LAST_DAY
