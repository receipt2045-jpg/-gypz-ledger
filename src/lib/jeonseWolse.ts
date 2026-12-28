/**
 * 전세 vs 월세 (2026-12-28) — 돼지툰 「전세 vs 월세」(12/29) 댓글로 받은 링크가 오는 자리.
 * 숫자·규칙은 모두 이 파일 한 곳에. 바뀌면 여기만 고치고 JEONSE_BASE_DATE를 올린다.
 *
 * 기본 계산(툰과 같은 식): (전세금 − 월세 보증금) × 금리 ÷ 12 = 손익분기 월세.
 * 양쪽에 똑같이 들어가는 보증금은 빼고, 전세라서 더 묶이는 돈(차액)의 값만 월세와 견준다.
 *
 * 자세히 칸
 * - 차액은 대출로 먼저 채우고 나머지를 내 돈으로 본다(월세로 가면 대출부터 덜 받는다고 보는 셈).
 *   내 돈 금리를 비우면 대출 금리와 같게 — 툰의 식 그대로.
 * - 전세보증금 반환보증 보증료율: 주택도시보증공사(HUG) 전세보증금반환보증 안내의 요율표 (2026-12-29, 2026 업무안내서 73쪽과 대조).
 *   보증료 = 보증금 × 요율 × 기간. 할인(사회배려 40~60%)은 넣지 않았다.
 * - 월세 세액공제: 총급여 5,500만 이하 17%, 8,000만 이하 15%. 한도는 2027-01-01 이후 낸 월세부터 연 1,400만
 *   (조세특례제한법 제95조의2, 법률 제22152호 2026-12-22 공포 — 조문 확인. 그 전에 낸 월세는 1,000만).
 *   청년은 2027~2029년에 낸 월세면 8,000만 이하도 17% — 나이는 시행령이라 계산엔 안 넣고 화면에 적어 둔다.
 * - 전세대출 원리금 소득공제: 갚은 돈의 40%, 청약저축과 합쳐 연 400만까지. 이자만 갚는다고 보고,
 *   줄어드는 세금은 연봉 구간마다 흔한 세율(15%·24%)로 어림한다. 지방소득세는 양쪽 다 뺐다.
 */
export const JEONSE_BASE_DATE = '2026년 12월 29일'

const MAN = 10_000
const EOK = 100_000_000

export const RENT_CREDIT_CAP = 14_000_000
export const LOAN_DEDUCT_RATE = 0.4
export const LOAN_DEDUCT_CAP = 4_000_000

/** 연봉 구간 — none이면 연말정산은 계산에 넣지 않는다 */
export type PayBand = 'none' | 'u55' | 'u80' | 'o80'
/** 전세보증금 반환보증 — none이면 안 넣는다 */
export type Guarantee = 'none' | 'apt' | 'etc'
/** 부채비율 (선순위 빚 + 전세금) ÷ (집값 × 90%) */
export type DebtRatio = '70' | '80' | 'over'
/** HUG 임차인용 가입 한도 — 수도권 7억, 그 밖 5억. 이보다 크면 화면에 안내를 띄운다 */
export const GUARANTEE_LIMIT_LOCAL = 500_000_000

export interface JeonseInput {
  jeonse: number // 전세금
  deposit: number // 월세 보증금
  rent: number // 월세
  rate: number // 전세대출 금리(연 %)
  loan: number // 전세대출 받을 금액
  ownRate: number // 내 돈을 넣어 두면 받을 금리(연 %) — 0이면 대출 금리와 같게
  guarantee: Guarantee
  debtRatio: DebtRatio
  pay: PayBand
}

/** 툰 5장 예시 그대로 — 전세 3억, 보증금 5천, 연 4.5% → 약 94만 원 */
export const DEFAULT_JEONSE: JeonseInput = {
  jeonse: 3 * EOK,
  deposit: 5_000 * MAN,
  rent: 80 * MAN,
  rate: 4.5,
  loan: 2 * EOK,
  ownRate: 0,
  guarantee: 'none',
  debtRatio: '80',
  pay: 'none',
}

const TAX: Record<PayBand, { credit: number; bracket: number }> = {
  none: { credit: 0, bracket: 0 },
  u55: { credit: 0.17, bracket: 0.15 },
  u80: { credit: 0.15, bracket: 0.15 },
  o80: { credit: 0, bracket: 0.24 },
}

/** 보증료율(연 %) — [보증금 상한, 70% 이하, 80% 이하, 80% 초과] */
const GUARANTEE_RATES: Record<'apt' | 'etc', [number, number, number, number][]> = {
  apt: [
    [1 * EOK, 0.097, 0.117, 0.137],
    [2 * EOK, 0.102, 0.124, 0.146],
    [5 * EOK, 0.107, 0.131, 0.154],
    [Infinity, 0.113, 0.138, 0.164],
  ],
  etc: [
    [1 * EOK, 0.111, 0.142, 0.172],
    [2 * EOK, 0.117, 0.151, 0.184],
    [5 * EOK, 0.124, 0.161, 0.197],
    [Infinity, 0.132, 0.172, 0.211],
  ],
}

export function guaranteeRate(deposit: number, kind: Guarantee, ratio: DebtRatio): number {
  if (kind === 'none') return 0
  const row = GUARANTEE_RATES[kind].find(([max]) => deposit <= max)!
  return row[ratio === '70' ? 1 : ratio === '80' ? 2 : 3]
}

/** 전세대출 이자로 1년에 줄어드는 세금 */
function loanTaxSaved(loan: number, rate: number, pay: PayBand): number {
  const interest = (loan * rate) / 100
  return Math.min(interest * LOAN_DEDUCT_RATE, LOAN_DEDUCT_CAP) * TAX[pay].bracket
}

/** 월세 세액공제로 한 달에 돌려받는 셈인 돈 */
export function rentCredit(rent: number, pay: PayBand): number {
  return (Math.min(rent * 12, RENT_CREDIT_CAP) * TAX[pay].credit) / 12
}

export interface JeonseResult {
  /** 전세라서 더 묶이는 돈 */
  gap: number
  loanPart: number
  ownPart: number
  // ── 전세 쪽 한 달
  loanInterest: number
  ownInterest: number
  guaranteeFee: number
  loanTax: number
  jeonseMonthly: number
  // ── 월세 쪽 한 달
  credit: number
  rentMonthly: number
  /** 월세가 이 금액이면 둘이 똑같다 */
  breakEven: number
  /** 한 달 차이 (+면 월세가 싸다) */
  diff: number
  winner: 'jeonse' | 'rent' | 'same'
}

/** 한 달 차이가 이보다 작으면 비슷하다고 본다 */
export const SAME_WITHIN = 10_000

export function computeJeonse(v: JeonseInput): JeonseResult {
  const gap = Math.max(0, v.jeonse - v.deposit)
  const loan = Math.min(v.loan, v.jeonse)
  const loanPart = Math.min(loan, gap)
  const ownPart = gap - loanPart
  const ownRate = v.ownRate > 0 ? v.ownRate : v.rate

  const loanInterest = (loanPart * v.rate) / 100 / 12
  const ownInterest = (ownPart * ownRate) / 100 / 12
  const guaranteeFee =
    (v.jeonse * guaranteeRate(v.jeonse, v.guarantee, v.debtRatio)) / 100 / 12
  // 월세로 가도 남는 대출이 있으면 그 몫의 공제는 양쪽이 같다
  const loanTax =
    (loanTaxSaved(loan, v.rate, v.pay) - loanTaxSaved(loan - loanPart, v.rate, v.pay)) / 12
  const jeonseMonthly = loanInterest + ownInterest + guaranteeFee - loanTax

  const credit = rentCredit(v.rent, v.pay)
  const rentMonthly = v.rent - credit

  // 공제를 받고 나서 전세와 똑같아지는 월세 — 한도(연 1,400만)를 넘으면 공제는 더 안 늘어난다
  const c = TAX[v.pay].credit
  const under = jeonseMonthly / (1 - c)
  const breakEven =
    under * 12 <= RENT_CREDIT_CAP ? under : jeonseMonthly + (RENT_CREDIT_CAP * c) / 12

  const diff = jeonseMonthly - rentMonthly
  return {
    gap,
    loanPart,
    ownPart,
    loanInterest,
    ownInterest,
    guaranteeFee,
    loanTax,
    jeonseMonthly,
    credit,
    rentMonthly,
    breakEven,
    diff,
    winner: Math.abs(diff) < SAME_WITHIN ? 'same' : diff > 0 ? 'rent' : 'jeonse',
  }
}

/** 표에서 바로 찾기 — 보증금 차액 × 금리 */
export const GAP_STEPS = [1, 1.5, 2, 2.5, 3, 4].map((n) => n * EOK)
export const RATE_STEPS = [4, 4.5, 5]
export const simpleBreakEven = (gap: number, rate: number) => (gap * rate) / 100 / 12

/** 금리가 바뀌면 — 지금 금리에서 위아래 0.5%p씩 */
export const rateSteps = (rate: number) =>
  [-1, -0.5, 0, 0.5, 1].map((d) => Math.round((rate + d) * 100) / 100).filter((r) => r > 0)

export const JEONSE_SAVE_KEY = 'moabuli.jeonse.v1'

export function readJeonseInput(): JeonseInput {
  try {
    const saved = JSON.parse(localStorage.getItem(JEONSE_SAVE_KEY) ?? 'null')
    if (!saved || typeof saved.jeonse !== 'number') return DEFAULT_JEONSE
    return { ...DEFAULT_JEONSE, ...saved }
  } catch {
    return DEFAULT_JEONSE
  }
}
