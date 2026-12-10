import { afterEach, describe, expect, it } from 'vitest'
import { daysLeftInYm, periodDays, periodLabel, setMonthStartDay, ymOfDate, ymOfDay } from './format'
import { noSpendDays } from './noSpend'
import { ymOfIso } from './confessLedger'

describe('우리집 한 달 시작일 (2026-10-07 제보: 급여일 15일 기준으로 한 달)', () => {
  afterEach(() => setMonthStartDay(1))

  it('기본(1일)은 예전과 같다', () => {
    expect(ymOfDate(new Date(2026, 9, 1))).toBe('2026-10')
    expect(ymOfDate(new Date(2026, 9, 31))).toBe('2026-10')
    expect(periodLabel('2026-10')).toBe('10월 1일 ~ 10월 31일')
    expect(periodLabel('2026-02')).toBe('2월 1일 ~ 2월 28일')
  })

  it('15일 시작이면 14일까지는 앞 달, 15일부터 그 달', () => {
    setMonthStartDay(15)
    expect(ymOfDate(new Date(2026, 9, 14))).toBe('2026-09')
    expect(ymOfDate(new Date(2026, 9, 15))).toBe('2026-10')
    expect(ymOfDate(new Date(2026, 10, 14))).toBe('2026-10')
    expect(periodLabel('2026-10')).toBe('10월 15일 ~ 11월 14일')
  })

  it('연말·연초도 이어진다', () => {
    setMonthStartDay(25)
    expect(ymOfDate(new Date(2027, 0, 10))).toBe('2026-12')
    expect(periodLabel('2026-12')).toBe('12월 25일 ~ 1월 24일')
  })

  it('경조사 날짜·소비 기록 시각도 같은 기준으로', () => {
    setMonthStartDay(15)
    expect(ymOfDay('2026-10-10')).toBe('2026-09')
    expect(ymOfIso(new Date(2026, 9, 20, 9).toISOString())).toBe('2026-10')
  })

  it('1~28일만 — 그 밖은 1일로', () => {
    setMonthStartDay(31)
    expect(periodLabel('2026-10')).toBe('10월 1일 ~ 10월 31일')
  })
})

describe('daysLeftInYm — 남은 날 (오늘 포함)', () => {
  afterEach(() => setMonthStartDay(1))

  it('1일 시작: 10월 23일이면 31일까지 9일', () => {
    expect(daysLeftInYm('2026-10', new Date(2026, 9, 23, 21))).toBe(9)
    expect(daysLeftInYm('2026-10', new Date(2026, 9, 31))).toBe(1)
  })

  it('15일 시작: 10월 달은 11월 14일까지', () => {
    setMonthStartDay(15)
    expect(daysLeftInYm('2026-10', new Date(2026, 10, 10))).toBe(5)
  })
})

describe('가계부 달력 날짜 (2026-12-10 의견: "12월 소비기록이 있는데 0원으로 떠요")', () => {
  afterEach(() => setMonthStartDay(1))

  it('1일 시작은 그 달 1일~말일', () => {
    const d = periodDays('2026-02')
    expect(d[0]).toBe('2026-02-01')
    expect(d.at(-1)).toBe('2026-02-28')
    expect(d).toHaveLength(28)
  })

  it('10일 시작이면 12월은 12/10~1/9 — 12/1~9는 11월 달력에', () => {
    setMonthStartDay(10)
    const dec = periodDays('2026-12')
    expect(dec[0]).toBe('2026-12-10')
    expect(dec.at(-1)).toBe('2027-01-09')
    expect(dec).toHaveLength(31)
    expect(periodDays('2026-11')).toContain('2026-12-09')
    expect(dec.every((day) => ymOfDay(day) === '2026-12')).toBe(true)
  })

  it('무지출 하트도 그 기간만 — 12/1~9를 12월 무지출로 찍지 않는다', () => {
    setMonthStartDay(10)
    const rec = (day: string) => ({
      createdAt: new Date(`${day}T12:00:00`).toISOString(),
      kind: 'variable',
      category: '식비',
      amount: 5000,
    })
    const all = [rec('2026-11-20'), rec('2026-12-03')]
    const hearts = noSpendDays('2026-12', [], all, '2026-12-12', periodDays('2026-12'))
    expect([...hearts].sort()).toEqual(['2026-12-10', '2026-12-11'])
  })
})
