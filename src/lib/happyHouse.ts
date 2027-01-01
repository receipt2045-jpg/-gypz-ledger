/**
 * SH 2026년 3차 행복주택 소득 계산기 (2027-01-01) — 돼지툰 「행복주택」(1/4) 댓글 '행복'으로 받은 링크가 오는 자리.
 * 숫자·규칙은 모두 이 파일 한 곳에. 다음 모집 공고가 나오면 여기만 고친다.
 *
 * 공고 2026-12-23 (주택관리번호 2026-000657). 공고문 원문과 대조(2027-01-01):
 * 소득 18쪽, 총자산 19쪽, 자동차 20쪽, 대학생 21쪽, 청년 23쪽, 신혼부부 25쪽.
 * 1인·2인 금액에는 가구원 수 가산(1인 +20%p, 2인 +10%p)이 이미 들어 있다.
 */
export const HAPPY_NOTICE_URL =
  'https://www.i-sh.co.kr/main/lay2/program/S1T294C297/www/brd/m_247/view.do?multi_itm_seq=2&seq=315316'
/** 인터넷 접수 마감 2027-01-13(수) 17:00 */
export const HAPPY_CLOSE = new Date('2027-01-13T17:00:00+09:00')
/** 접수가 끝났는지 — 끝나면 '지난 모집 기준'으로 말을 바꾼다 (2027-01-02 점검) */
export const happyClosed = (now = Date.now()) => now > HAPPY_CLOSE.getTime()
export const HAPPY_SAVE_KEY = 'moabuli-happy-house'

export type Who = 'youth' | 'newly' | 'student' | 'senior'
/** 2023-03-28 이후 태어난 자녀 — 1명이면 +10%p, 2명 이상이거나 그 전에 태어난 자녀도 있으면 +20%p */
export type Babies = '0' | '1' | '2'

/** 가구원 수(1~5)별 월 소득 한도 — 줄: 가산 0, +10, +20, +30, +40%p. 없는 칸은 null */
const LIMITS: (number | null)[][] = [
  [4_576_036, 6_452_897, 8_168_429, 8_802_202, 9_326_985],
  [null, 7_039_524, 8_985_272, 9_682_422, 10_259_684],
  [null, 7_626_151, 9_802_115, 10_562_642, 11_192_382],
  [null, null, 10_618_958, 11_442_863, 12_125_081],
  [null, null, null, 12_323_083, 13_057_779],
]
/** 6인부터 한 명 늘 때마다 더하는 금액 */
const PER_PERSON = [579_278, 637_205, 695_133, 753_061, 810_989]

export const ASSET_LIMITS: Record<Who, [number, number, number]> = {
  student: [108_000_000, 119_000_000, 130_000_000],
  youth: [251_000_000, 276_000_000, 301_000_000],
  newly: [345_000_000, 379_000_000, 413_000_000],
  senior: [345_000_000, 379_000_000, 413_000_000],
}
export const CAR_LIMITS: [number, number, number] = [45_420_000, 49_960_000, 54_510_000]

export interface HappyInput {
  who: Who
  /** 청년만: 혼자 살거나 세대원이면 본인 소득만 1인 기준으로 본다 */
  alone: boolean
  people: number
  dual: boolean
  babies: Babies
  income: number
}

export const DEFAULT_HAPPY: HappyInput = {
  who: 'youth',
  alone: true,
  people: 2,
  dual: false,
  babies: '0',
  income: 0,
}

/** 계산에 쓰는 가구원 수 — 태어날 아기(태아)도 센다 */
export function familySize(v: HappyInput): number {
  if (v.who === 'youth' && v.alone) return 1
  const min = v.who === 'newly' ? 2 : 1
  return Math.max(min, Math.min(8, Math.round(v.people) || min))
}

export interface HappyResult {
  people: number
  /** 기본에 더해진 %p (0·10·20·30·40) */
  plus: number
  limit: number
  /** 한도 − 내 소득 (음수면 넘음) */
  left: number
  ok: boolean
  asset: number
  /** 대학생은 자동차가 없어야 해서 0 */
  car: number
}

export function computeHappy(v: HappyInput): HappyResult {
  const people = familySize(v)
  const baby = Number(v.babies)
  const single = v.who === 'youth' && v.alone
  const want = single ? 0 : (v.who === 'newly' && v.dual ? 2 : 0) + baby
  const col = Math.min(people, 5) - 1
  // 공고 표에 칸이 없는 조합이면 그 가구원 수에서 있는 가장 높은 줄
  let row = want
  while (row > 0 && LIMITS[row][col] === null) row -= 1
  const limit = (LIMITS[row][col] ?? 0) + Math.max(0, people - 5) * PER_PERSON[row]
  return {
    people,
    plus: row * 10,
    limit,
    left: limit - v.income,
    ok: v.income <= limit,
    asset: ASSET_LIMITS[v.who][baby],
    car: v.who === 'student' ? 0 : CAR_LIMITS[baby],
  }
}

export function readHappyInput(): HappyInput {
  try {
    const o = JSON.parse(localStorage.getItem(HAPPY_SAVE_KEY) ?? '') as Partial<HappyInput>
    const v = { ...DEFAULT_HAPPY, ...o }
    const good =
      v.who in ASSET_LIMITS &&
      ['0', '1', '2'].includes(v.babies) &&
      Number.isFinite(v.people) &&
      Number.isFinite(v.income) &&
      v.income >= 0
    return good ? v : DEFAULT_HAPPY
  } catch {
    return DEFAULT_HAPPY
  }
}
