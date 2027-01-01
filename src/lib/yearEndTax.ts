// ── 연말정산: 맞벌이 부부 카드 사용 판단 ──────────
//
// 부부의 카드 사용액은 합산되지 않고 명의자 기준으로 각각 공제된다.
// 그래서 "누구 카드로 쓸까"가 실제로 세금을 바꾸는 결정이 된다.
//
// 두 힘이 반대로 작용한다:
//   ① 소득이 적을수록 '총급여의 25%' 문턱을 넘기 쉽다 → 공제가 시작된다
//   ② 소득이 많을수록 세율이 높다 → 같은 공제액이라도 아끼는 세금이 크다
// 그래서 답이 상황에 따라 뒤집힌다. 이 파일은 그 갈림길을 계산한다.
//
// 모든 값은 참고용 추정이다. 실제 공제는 부양가족·의료비·연금 등에 따라 달라진다.

/** 연봉·사용액 입력 저장 위치 (연말정산 화면과 홈 오늘 카드가 함께 읽음) */
export const YEAREND_SAVE_KEY = 'gypz-yearend-input'

export interface YearEndInput {
  gross1: number
  gross2: number
  spent1: number
  spent2: number
  /** 사용액을 넣은 해 */
  year?: string
  /** 아이를 기본공제로 올리는 사람 (1·2) — 그 사람만 카드 공제 한도가 늘어난다 (2026 사용분부터) */
  kidsTo?: 0 | 1 | 2
}

/** 카드 공제가 안 되는 지출 — 보험료·관리비·월세 같은 주거비·세금 (2026-11-19 점검) */
const NOT_DEDUCTIBLE = new Set(['보험', '주거', '세금'])

/**
 * 계산에 쓸 사용액 — 직접 넣었으면 그 값(카드사 앱에서 본 올해 총액), 비웠으면 소비 기록에 쌓인 카드값.
 * 2026-11-19 점검: 예전엔 둘을 더해서 카드사 총액을 넣은 사람은 두 번 셌다.
 */
export function cardSpentTotal(manual: number, fromApp: number): number {
  return manual > 0 ? manual : fromApp
}

/**
 * 올해 고백에 쌓인 카드 사용액 (명의자별).
 *
 * 카드 공제 대상은 소비 지출이라 저축·투자·수입은 뺀다.
 * 카드 주인을 안 고른 기록은 누구 것인지 모르므로 세지 않는다.
 */
export function cardSpentFromConfessions(
  confessions: {
    kind: string
    category?: string
    amount: number
    cardOwner?: 1 | 2
    createdAt: string
  }[],
  year = String(yearEndYear()),
): [number, number] {
  let a = 0
  let b = 0
  for (const c of confessions) {
    if (c.cardOwner !== 1 && c.cardOwner !== 2) continue
    if (c.kind !== 'variable' && c.kind !== 'fixed') continue
    if (c.category && NOT_DEDUCTIBLE.has(c.category)) continue
    // 저장된 시각은 UTC라 글자로 자르면 1월 1일 아침 9시 전 기록이 작년이 된다
    if (String(new Date(c.createdAt).getFullYear()) !== year) continue
    if (c.cardOwner === 1) a += c.amount
    else b += c.amount
  }
  return [a, b]
}

/**
 * 지금 연말정산에서 보는 해 — 1·2월은 지난해에 쓴 돈으로 정산하는 때라 지난해 (2027-01-02 점검).
 * 예전엔 1월 1일이 되자마자 지난해 사용액이 지워져, 정작 연말정산 하는 달에 0원으로 보였다.
 */
export function yearEndYear(now = new Date()): number {
  return now.getMonth() < 2 ? now.getFullYear() - 1 : now.getFullYear()
}

/** 저장 모양: 겉에는 마지막에 고친 해의 값(예전 모양 그대로), byYear에 해마다 따로 */
type StoredYearEnd = YearEndInput & { byYear?: Record<string, YearEndInput> }

function readStored(): StoredYearEnd {
  const zero = { gross1: 0, gross2: 0, spent1: 0, spent2: 0 }
  try {
    return { ...zero, ...JSON.parse(localStorage.getItem(YEAREND_SAVE_KEY) ?? '{}') }
  } catch {
    return zero
  }
}

const thisYear = () => String(new Date().getFullYear())

/**
 * 그해에 넣은 연봉·카드 사용액.
 * 그해에 넣은 게 없으면 연봉은 마지막 값으로 채우고 카드 사용액은 비운다 (2026-11-19 점검: 작년 사용액이 올해로 섞였다).
 * 2027-01-02: 작년에 넣은 값도 지우지 않고 해마다 따로 둔다. 작년 연말정산은 1~2월에 한다.
 */
export function readYearEndInput(year = thisYear()): YearEndInput {
  const { byYear, ...last } = readStored()
  const own = byYear?.[year]
  if (own) return { ...last, ...own, year }
  // 해를 안 적던 때(2026-11-19 전)의 값은 2026년 것
  return (last.year ?? '2026') === year
    ? { ...last, year }
    : { ...last, spent1: 0, spent2: 0, year }
}

export function saveYearEndInput(year: string, patch: Partial<YearEndInput>): YearEndInput {
  const { byYear, ...last } = readStored()
  const next = { ...readYearEndInput(year), ...patch, year }
  const lastYear = last.year ?? '2026'
  const kept = last.gross1 || last.gross2 || last.spent1 || last.spent2 ? { [lastYear]: last } : {}
  localStorage.setItem(
    YEAREND_SAVE_KEY,
    JSON.stringify({ ...next, byYear: { ...kept, ...byYear, [year]: next } }),
  )
  return next
}

/** 신용카드 등 사용액 소득공제가 시작되는 지점 (총급여의 25%) */
export const CARD_THRESHOLD_RATE = 0.25
/** 의료비 세액공제가 시작되는 지점 (총급여의 3%) */
export const MEDICAL_THRESHOLD_RATE = 0.03

/** 결제수단별 공제율 */
export const CARD_RATE = {
  credit: 0.15, // 신용카드
  check: 0.3, // 체크카드·현금영수증
  market: 0.4, // 전통시장 (대중교통은 2026년에 쓴 돈까지)
} as const

/** 신용카드 등 소득공제 기본 한도 (공제금액 기준) */
/**
 * 기본 공제 한도 — 2026년 사용분부터 자녀 1명당 7천만 이하 +50만, 초과 +25만 (최대 2명).
 * 출처: 기재부 「2026년부터 이렇게 달라집니다」, 「2025 핵심 개정세법」 7쪽 (2026-12-01 확인)
 */
export function cardDeductionLimit(gross: number, kids = 0): number {
  const k = Math.min(2, Math.max(0, kids))
  return gross <= 70_000_000 ? 3_000_000 + k * 500_000 : 2_500_000 + k * 250_000
}

/**
 * 근로자가 내는 4대보험료 — 과세표준에서 빠진다. 해마다 요율이 달라 쓴 해에 맞춘다.
 * 2026년: 국민연금 4.75%(기준소득월액 상한 659만), 건강 3.595%, 장기요양 건강의 13.14%, 고용 0.9%.
 * 2027년: 국민연금 5.0%, 건강 그대로, 장기요양 13.90%, 고용 1.0% (국민연금공단·건강보험공단·고용노동부, 2027-01-02 확인).
 * 2026-12-01 점검: 이걸 안 빼서 총급여 약 6,450만~7,080만은 세율이 24%로 나왔다(실제는 대부분 15%).
 */
export function socialInsurance(gross: number, year = yearEndYear()): number {
  const r =
    year >= 2027
      ? { pension: 0.05, care: 0.139, job: 0.01 }
      : { pension: 0.0475, care: 0.1314, job: 0.009 }
  const pension = Math.min(gross, 6_590_000 * 12) * r.pension
  const health = gross * 0.03595
  return Math.round(pension + health + health * r.care + gross * r.job)
}

/** 공제가 시작되는 사용액 */
export function cardThreshold(gross: number): number {
  return Math.round(gross * CARD_THRESHOLD_RATE)
}

/** 의료비 공제가 시작되는 지출액 */
export function medicalThreshold(gross: number): number {
  return Math.round(gross * MEDICAL_THRESHOLD_RATE)
}

/** 근로소득공제 (총급여 구간별) */
export function laborIncomeDeduction(gross: number): number {
  if (gross <= 5_000_000) return Math.round(gross * 0.7)
  if (gross <= 15_000_000) return Math.round(3_500_000 + (gross - 5_000_000) * 0.4)
  if (gross <= 45_000_000) return Math.round(7_500_000 + (gross - 15_000_000) * 0.15)
  if (gross <= 100_000_000) return Math.round(12_000_000 + (gross - 45_000_000) * 0.05)
  return Math.round(14_750_000 + (gross - 100_000_000) * 0.02)
}

/**
 * 과세표준 대략 추정 — 근로소득공제·본인 기본공제(150만)·근로자 4대보험료를 반영한다.
 * 부양가족·개인연금 등은 사람마다 달라 여기서 다루지 않는다.
 * 세율 구간을 가늠하는 용도로만 쓴다.
 */
export function estimatedTaxBase(gross: number, year = yearEndYear()): number {
  return Math.max(0, gross - laborIncomeDeduction(gross) - 1_500_000 - socialInsurance(gross, year))
}

const BRACKETS: { upTo: number; rate: number }[] = [
  { upTo: 14_000_000, rate: 0.06 },
  { upTo: 50_000_000, rate: 0.15 },
  { upTo: 88_000_000, rate: 0.24 },
  { upTo: 150_000_000, rate: 0.35 },
  { upTo: 300_000_000, rate: 0.38 },
  { upTo: 500_000_000, rate: 0.4 },
  { upTo: 1_000_000_000, rate: 0.42 },
  { upTo: Infinity, rate: 0.45 },
]

/** 과세표준에 적용되는 한계세율 (지방소득세 10% 제외) */
export function marginalRate(taxBase: number): number {
  return BRACKETS.find((b) => taxBase <= b.upTo)!.rate
}

export interface MemberInput {
  /** 총급여 (세전 연봉에서 비과세를 뺀 금액) */
  gross: number
  /** 올해 지금까지 이 사람 명의로 쓴 카드·현금영수증 합계 */
  spent: number
  /** 이 사람이 기본공제로 올리는 자녀 수 — 카드 공제 한도가 늘어난다 */
  kids?: number
  /** 돈을 쓴 해 — 4대보험 요율이 해마다 다르다. 안 넣으면 지금 정산하는 해 */
  year?: number
}

/** 과세표준에 매기는 산출세액 (지방소득세 제외) */
export function incomeTax(taxBase: number): number {
  let tax = 0
  let lower = 0
  for (const b of BRACKETS) {
    if (taxBase <= lower) break
    tax += (Math.min(taxBase, b.upTo) - lower) * b.rate
    lower = b.upTo
  }
  return Math.round(tax)
}

/**
 * 근로소득세액공제 — 산출세액 130만 원까지 55%, 넘는 부분 30%, 총급여별 한도.
 * 2026-12-14 점검: 이걸 빼먹어 연봉 낮은 쪽의 '줄어드는 세금'이 두 배 넘게 나왔다
 * (연봉 3천·공제 127만 5천 → 21만 원으로 표시, 실제는 약 9만 5천 원).
 * 세금이 줄면 이 공제도 같이 줄어서, 실제로 아끼는 돈은 공제액 × 세율보다 작다.
 */
export function laborTaxCredit(gross: number, calcTax: number): number {
  const raw = calcTax <= 1_300_000 ? calcTax * 0.55 : 715_000 + (calcTax - 1_300_000) * 0.3
  let cap: number
  if (gross <= 33_000_000) cap = 740_000
  else if (gross <= 70_000_000) cap = Math.max(660_000, 740_000 - (gross - 33_000_000) * 0.008)
  else if (gross <= 120_000_000) cap = Math.max(500_000, 660_000 - (gross - 70_000_000) * 0.5)
  else cap = Math.max(200_000, 500_000 - (gross - 120_000_000) * 0.5)
  return Math.round(Math.min(raw, cap))
}

/** 표준세액공제 — 의료비·보험료 같은 특별세액공제를 안 받는 근로자 */
const STANDARD_CREDIT = 130_000

/**
 * 올해 최종으로 내는 세금(지방소득세 포함) 대략 — 카드 공제 extraDeduction을 넣었을 때.
 * 부양가족·연금·특별세액공제는 집마다 달라 넣지 않는다.
 */
export function finalTaxEstimate(gross: number, extraDeduction = 0, year = yearEndYear()): number {
  const base = Math.max(0, estimatedTaxBase(gross, year) - extraDeduction)
  const calc = incomeTax(base)
  const tax = Math.max(0, calc - laborTaxCredit(gross, calc) - STANDARD_CREDIT)
  return Math.round(tax * 1.1)
}

/** 소득공제 deduction이 실제로 줄여 주는 세금 (지방소득세 포함) */
export function taxSavedBy(gross: number, deduction: number, year = yearEndYear()): number {
  if (gross <= 0 || deduction <= 0) return 0
  return Math.max(0, finalTaxEstimate(gross, 0, year) - finalTaxEstimate(gross, deduction, year))
}

export interface MemberStatus {
  gross: number
  spent: number
  threshold: number // 공제 시작점
  remaining: number // 문턱까지 남은 금액 (넘었으면 0)
  cleared: boolean // 문턱을 넘었는지
  rate: number // 한계세율
  limit: number // 공제금액 한도
  /** 문턱 초과분을 신용카드(15%)로 봤을 때의 대략적인 공제금액 */
  estimatedDeduction: number
  /**
   * 그 공제로 실제로 줄어드는 세금(지방소득세 포함) — 공제 전후 최종 세금의 차이.
   * 2026-12-01 점검: '예상 공제액 45만원'을 돌려받는 돈으로 읽었다(실제로 줄어드는 세금은 약 7만원).
   * 2026-12-14 점검: 공제액 × 세율 × 1.1은 근로소득세액공제가 같이 줄어드는 걸 빼먹어 연봉 낮은 쪽을 부풀렸다.
   */
  taxSaved: number
  limitReached: boolean // 더 써도 공제가 늘지 않는 상태
  /** 지금부터 신용카드로 100만 원 더 쓰면 더 줄어드는 세금 — 둘 다 문턱을 넘었을 때 비교용 */
  nextSaved: number
}

/** 둘 다 문턱을 넘었을 때 '다음 100만 원'을 누구 카드로 쓸지 비교하는 금액 */
const NEXT_SPEND = 1_000_000

export function statusOf({ gross, spent, kids = 0, year = yearEndYear() }: MemberInput): MemberStatus {
  const threshold = cardThreshold(gross)
  const over = Math.max(0, spent - threshold)
  const limit = cardDeductionLimit(gross, kids)
  const raw = Math.round(over * CARD_RATE.credit)
  const estimatedDeduction = Math.min(raw, limit)
  const rate = marginalRate(estimatedTaxBase(gross, year))
  return {
    gross,
    spent,
    threshold,
    remaining: Math.max(0, threshold - spent),
    cleared: spent >= threshold && gross > 0,
    rate,
    limit,
    estimatedDeduction,
    taxSaved: taxSavedBy(gross, estimatedDeduction, year),
    nextSaved:
      taxSavedBy(gross, Math.min(limit, estimatedDeduction + NEXT_SPEND * CARD_RATE.credit), year) -
      taxSavedBy(gross, estimatedDeduction, year),
    limitReached: raw >= limit && limit > 0,
  }
}

export type Winner = 1 | 2 | 'either' | 'none'

export interface CardAdvice {
  winner: Winner
  /** 왜 그런지 — 화면에 그대로 쓰는 한 문장 */
  reason: string
  a: MemberStatus
  b: MemberStatus
}

/**
 * 지금 누구 카드를 쓰는 게 유리한지.
 * 판단 순서: 한도 소진 → 문턱 통과 여부 → 세율 → 남은 문턱
 */
export function recommendCard(m1: MemberInput, m2: MemberInput): CardAdvice {
  const a = statusOf(m1)
  const b = statusOf(m2)
  const pick = (winner: Winner, reason: string): CardAdvice => ({ winner, reason, a, b })

  // 1) 한도를 다 채웠으면 더 써도 공제가 안 늘어난다
  if (a.limitReached && b.limitReached) {
    return pick('none', '두 분 다 공제 한도를 채웠어요. 이제부터는 혜택이 좋은 카드로 쓰세요.')
  }
  if (a.limitReached)
    return pick(2, '한 분은 공제 한도를 이미 채웠어요. 남은 쪽으로 쓰는 게 이득이에요.')
  if (b.limitReached)
    return pick(1, '한 분은 공제 한도를 이미 채웠어요. 남은 쪽으로 쓰는 게 이득이에요.')

  // 2) 한 명만 문턱을 넘었으면, 넘은 사람은 쓰는 족족 공제된다
  if (a.cleared && !b.cleared) return pick(1, '문턱을 넘었으니 여기서 쓰는 금액은 바로 공제돼요.')
  if (b.cleared && !a.cleared) return pick(2, '문턱을 넘었으니 여기서 쓰는 금액은 바로 공제돼요.')

  // 3) 둘 다 넘었으면 같은 돈을 더 썼을 때 세금이 더 많이 주는 쪽 (세율 + 근로소득세액공제까지 계산)
  if (a.cleared && b.cleared) {
    const gap = a.nextSaved - b.nextSaved
    if (gap > 2_000)
      return pick(1, '두 분 다 문턱을 넘었어요. 같은 돈을 써도 이쪽 세금이 더 많이 줄어요.')
    if (gap < -2_000)
      return pick(2, '두 분 다 문턱을 넘었어요. 같은 돈을 써도 이쪽 세금이 더 많이 줄어요.')
    return pick(
      'either',
      '두 분 다 문턱을 넘었고 줄어드는 세금도 비슷해요. 어느 쪽으로 쓰셔도 돼요.',
    )
  }

  // 4) 둘 다 못 넘었으면 문턱이 가까운 쪽부터 넘기는 게 빠르다
  if (a.remaining < b.remaining)
    return pick(1, '문턱까지 남은 금액이 더 적어요. 먼저 넘겨두면 그 뒤부터 공제가 시작돼요.')
  if (b.remaining < a.remaining)
    return pick(2, '문턱까지 남은 금액이 더 적어요. 먼저 넘겨두면 그 뒤부터 공제가 시작돼요.')
  return pick('either', '두 분의 조건이 같아요. 어느 쪽으로 쓰셔도 비슷해요.')
}

/** 항목별 기본 원칙 — 계산이 아니라 알고 있으면 득이 되는 규칙 */
export const RULES = [
  {
    title: '의료비는 소득이 적은 쪽으로',
    body: '의료비는 총급여의 3%를 넘어야 공제가 시작돼요. 소득이 적을수록 그 문턱이 낮아서 유리해요.',
  },
  {
    title: '부양가족은 소득이 많은 쪽으로',
    body: '인적공제는 세율이 높은 쪽에 붙일 때 아끼는 세금이 커져요.',
  },
  {
    title: '부부 카드는 합쳐지지 않아요',
    body: '카드 사용액은 명의자 기준으로 각각 계산돼요. 그래서 누구 카드로 쓰는지가 중요해요.',
  },
  {
    title: '문턱을 넘은 뒤엔 체크카드가 유리',
    body: '신용카드는 15%, 체크카드·현금영수증은 30%가 공제돼요. 문턱까지는 혜택 좋은 신용카드, 그 뒤는 체크카드가 정석이에요.',
  },
] as const
