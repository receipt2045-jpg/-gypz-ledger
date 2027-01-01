const EOK = 100_000_000
const MAN = 10_000

/** 천 단위 콤마만 (원 없이): 1234567 -> "1,234,567" */
export function formatComma(n: number): string {
  return Math.round(n).toLocaleString('ko-KR')
}

/** 천 단위 콤마 + 원: 1234567 -> "1,234,567원" */
export function formatWon(n: number): string {
  return `${formatComma(n)}원`
}

/**
 * 한국식 축약 표기: 123450000 -> "1억 2,345만원"
 * - 1만 미만은 그대로 "N원"
 * - 억/만 단위로 끊어서 표기, 만 미만 잔액은 절사
 */
export function abbreviateKRW(n: number): string {
  const sign = n < 0 ? '-' : ''
  const abs = Math.abs(Math.round(n))

  if (abs < MAN) {
    return `${sign}${formatComma(abs)}원`
  }

  const eok = Math.floor(abs / EOK)
  const man = Math.floor((abs % EOK) / MAN)

  const parts: string[] = []
  if (eok > 0) parts.push(`${formatComma(eok)}억`)
  if (man > 0) parts.push(`${formatComma(man)}만`)
  if (parts.length === 0) parts.push('0')

  return `${sign}${parts.join(' ')}원`
}

/**
 * 화면에서 서로 빼 보는 금액 — 만원으로 안 떨어지면 1억 밑은 원까지 다 쓴다.
 * 만원 밑을 버리면 '23만원/141만원 · 117만원 남음'처럼 셈이 안 맞아 보였다 (2026-12-22 초보자 검수).
 */
export function wonOrShort(n: number): string {
  const abs = Math.abs(n)
  return abs < 100_000 || (n % 10_000 !== 0 && abs < 100_000_000) ? formatWon(n) : abbreviateKRW(n)
}

/** 증감 표기: 부호 + 축약. positive 여부도 함께 반환 */
export function signedAbbrev(n: number): { text: string; positive: boolean; zero: boolean } {
  const zero = Math.round(n) === 0
  const positive = n > 0
  const prefix = zero ? '' : positive ? '+' : '-'
  return {
    text: `${prefix}${abbreviateKRW(Math.abs(n))}`,
    positive,
    zero,
  }
}

/** 입력 문자열에서 숫자만 추출 (음수 허용) */
export function parseNumber(str: string): number {
  const cleaned = str.replace(/[^\d-]/g, '')
  if (cleaned === '' || cleaned === '-') return 0
  const n = Number(cleaned)
  return Number.isFinite(n) ? n : 0
}

/** 비율(0~1)을 정수 퍼센트로: 0.523 -> "52%" */
export function formatPercent(ratio: number): string {
  if (!Number.isFinite(ratio)) return '0%'
  return `${Math.round(ratio * 100)}%`
}

/** "2026-07" -> "2026년 7월" */
export function formatYmKorean(ym: string): string {
  const [y, m] = ym.split('-')
  return `${y}년 ${Number(m)}월`
}

/** "2026-07" -> "7월" */
export function formatMonthKorean(ym: string): string {
  const [, m] = ym.split('-')
  return `${Number(m)}월`
}

/** ym 문자열 오프셋: shiftYm("2026-07", -1) -> "2026-06" */
export function shiftYm(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number)
  const base = y * 12 + (m - 1) + delta
  const ny = Math.floor(base / 12)
  const nm = (base % 12) + 1
  return `${ny}-${String(nm).padStart(2, '0')}`
}

// ── 우리집 한 달 시작일 (2026-10-07) ──
// 급여일이 15일인 집은 15일부터 다음 달 14일까지를 한 달로 쓴다. 달 이름은 시작하는 달.
// 스토어가 프로필을 읽을 때 setMonthStartDay로 맞춘다 — 날짜를 달로 바꾸는 곳은 모두 ymOfDate를 쓴다.
let monthStartDay = 1

export function setMonthStartDay(day: number | undefined) {
  monthStartDay = day && day >= 1 && day <= 28 ? Math.floor(day) : 1
}

export function getMonthStartDay(): number {
  return monthStartDay
}

/** 날짜가 속한 가계부 달 'YYYY-MM' — 시작일 전이면 앞 달 */
export function ymOfDate(d: Date): string {
  const y = d.getFullYear()
  const m = d.getMonth() + 1
  const ym = `${y}-${String(m).padStart(2, '0')}`
  return d.getDate() < monthStartDay ? shiftYm(ym, -1) : ym
}

/**
 * 그 가계부 달에 들어가는 날짜 'YYYY-MM-DD' 전부 — 시작일이 10일이면 12월은 12/10 ~ 1/9.
 * (2026-12-10 의견: "12월 소비기록이 있는데 0원으로 떠요" — 달력이 1~31일을 그려서
 *  12/1~9 기록(11월 가계부 몫)이 빠진 채 무지출 하트만 찍혔다)
 */
export function periodDays(ym: string): string[] {
  const [y, m] = ym.split('-').map(Number)
  const out: string[] = []
  const d = new Date(y, m - 1, monthStartDay)
  const end = new Date(y, m, monthStartDay) // 다음 달 시작일 (빼고)
  while (d < end) {
    out.push(d.toLocaleDateString('sv-SE'))
    d.setDate(d.getDate() + 1)
  }
  return out
}

/** 'YYYY-MM-DD' 날짜 글자(경조사 등)를 가계부 달로 — 시간대 없이 그 날짜 그대로 */
export function ymOfDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  return ymOfDate(new Date(y, (m || 1) - 1, d || 1))
}

/**
 * 그 달에 새로 적을 때 채워 둘 날짜: 오늘이 그 달 안이면 오늘, 아니면 그 달 첫날.
 * (2027-01-02: 17일에 시작하는 집의 12월에 '12월 1일'을 채우면 11월로 들어가 적자마자 사라졌다)
 */
export function defaultDayOf(ym: string): string {
  const today = new Date().toLocaleDateString('sv-SE')
  return ymOfDay(today) === ym ? today : periodDays(ym)[0]
}

/** 이 달의 기간 글자 — 시작일이 1일이면 null (예전과 같아 따로 안 보여준다) */
export function periodLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number)
  // 1일 시작도 기간을 보여 준다 (2026-11-21 의견: "며칠부터 며칠까지인지 안 떠요 — 12.1~12.31처럼")
  if (monthStartDay === 1) return `${m}월 1일 ~ ${m}월 ${new Date(y, m, 0).getDate()}일`
  const end = new Date(y, m, monthStartDay - 1) // 다음 달 (시작일 - 1)일
  return `${m}월 ${monthStartDay}일 ~ ${end.getMonth() + 1}월 ${end.getDate()}일`
}

/** 이 달이 끝나기까지 남은 날 (오늘 포함) — 하루에 얼마씩 쓸 수 있는지 나눌 때 */
export function daysLeftInYm(ym: string, now: Date = new Date()): number {
  const [y, m] = ym.split('-').map(Number)
  const end = new Date(y, m, monthStartDay - 1) // 이 달의 마지막 날
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.max(0, Math.round((end.getTime() - today.getTime()) / 86_400_000) + 1)
}

/** 오늘 기준 현재 ym (한 달 시작일 반영) */
export function currentYm(): string {
  return ymOfDate(new Date())
}

/** a에서 b까지 몇 달 (b가 뒤면 양수) */
export function monthsBetween(a: string, b: string): number {
  const [ay, am] = a.split('-').map(Number)
  const [by, bm] = b.split('-').map(Number)
  return (by - ay) * 12 + (bm - am)
}

/** 원 → "160" (만원 단위, 반올림). 부호는 붙이지 않는다 */
export const manAbs = (n: number): string => Math.round(Math.abs(n) / 10_000).toLocaleString('ko-KR')

/** 원 → "41.6" (만원 단위, 소수 한 자리까지) */
export const man1 = (n: number): string =>
  (n / 10_000).toLocaleString('ko-KR', { maximumFractionDigits: 1 })
