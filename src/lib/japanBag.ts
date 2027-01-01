/**
 * 일본 쇼핑 실구매가 계산기 (2027-01-01) — 돼지툰 「일본에서 명품 산다고?」(1/8) 댓글 '계산'으로 받은 링크가 오는 자리.
 * 숫자·규칙은 모두 이 파일 한 곳에.
 *
 * - 일본 소비세 10%는 2026-11-01부터 먼저 내고 공항 세관 확인 뒤 돌려받는다(일본 관광청). 같은 매장 하루 세금 빼고 5,000엔 이상.
 * - 여행자 면세 800달러, 간이세율: 옷·신발 18%, 가방과 그 밖의 물건 15%,
 *   고급 가방·시계 288,450원 + 1,923,000원 넘는 금액의 45% (관세청 인천공항 간이세율표, 2027-01-01 확인).
 * - 자진신고하면 관세 30% 감면, 20만원까지. 신고 안 하고 걸리면 낼 세금의 40% 가산세(2년 안에 2번 이상 60%).
 * - 고급 가방 기준을 면세 800달러를 빼기 전 값으로 보는지 뺀 값으로 보는지는 공식 글에서 못 찾았다.
 *   뺀 값으로 계산하고, 물건값이 200만원을 넘으면 더 나올 수 있다고 화면에 알린다.
 */
export const BAG_BASE_DATE = '2027년 1월 1일'
export const BAG_SAVE_KEY = 'moabuli-japan-bag'
export const CUSTOMS_URL = 'https://www.customs.go.kr/kcs/ad/tax/ItemTaxCalculation.do'

export const DUTY_FREE_USD = 800
const LUXURY_BASE = 1_923_000
const LUXURY_FIXED = 288_450
export const LUXURY_PRICE = 2_000_000

export type ItemKind = 'bag' | 'wear' | 'etc'
export const RATE_OF: Record<ItemKind, number> = { bag: 0.15, wear: 0.18, etc: 0.15 }

export interface BagInput {
  korea: number // 한국 판매가(원)
  yen: number // 일본 매장 가격(엔, 소비세 포함)
  kind: ItemKind
  refund: boolean // 일본 소비세를 돌려받는지
  fee: number // 해외 결제 수수료(%)
}

/** 툰 예시: 한국 250만원, 일본 약 209만원, 환급받으면 약 190만원 */
export const DEFAULT_BAG: BagInput = { korea: 2_500_000, yen: 252_000, kind: 'bag', refund: true, fee: 0 }

/** 세금 — 원 단위 아래 한 자리는 버린다 */
export function dutyOf(taxable: number, kind: ItemKind): number {
  if (taxable <= 0) return 0
  const t =
    kind === 'bag' && taxable > LUXURY_BASE
      ? LUXURY_FIXED + (taxable - LUXURY_BASE) * 0.45
      : taxable * RATE_OF[kind]
  return Math.floor(Math.round(t) / 10) * 10
}

export interface BagResult {
  shop: number // 일본에서 결제하는 돈(원)
  back: number // 돌려받는 소비세
  price: number // 환급까지 뺀 물건값
  free: number // 면세 한도(원)
  taxable: number
  duty: number // 감면 전 세금
  cut: number // 자진신고 감면
  penalty: number // 신고 안 하고 걸렸을 때 가산세
  fee: number
  total: number // 자진신고했을 때 실제로 드는 돈
  caught: number // 신고 안 하고 걸렸을 때
  saving: number // 한국 판매가 − total (음수면 한국이 쌈)
  looks: number // 가격표만 봤을 때 차이
  /** 고급 가방 세율이 걸릴 수 있는 값 */
  luxury: boolean
}

export function computeBag(v: BagInput, rate: { JPY: number; USD: number }): BagResult {
  const shop = v.yen * rate.JPY
  const net = v.yen / 1.1
  const back = v.refund && net >= 5_000 ? (v.yen - net) * rate.JPY : 0
  const price = shop - back
  const free = DUTY_FREE_USD * rate.USD
  const taxable = Math.max(0, price - free)
  const duty = dutyOf(taxable, v.kind)
  const cut = Math.min(duty * 0.3, 200_000)
  const penalty = duty * 0.4
  const fee = (shop * v.fee) / 100
  const total = price + duty - cut + fee
  return {
    shop,
    back,
    price,
    free,
    taxable,
    duty,
    cut,
    penalty,
    fee,
    total,
    caught: price + duty + penalty + fee,
    saving: v.korea - total,
    looks: v.korea - price,
    luxury: v.kind === 'bag' && price > LUXURY_PRICE,
  }
}

export function readBagInput(): BagInput {
  try {
    const o = JSON.parse(localStorage.getItem(BAG_SAVE_KEY) ?? '') as Partial<BagInput>
    const v = { ...DEFAULT_BAG, ...o }
    const good =
      v.kind in RATE_OF && [v.korea, v.yen, v.fee].every((n) => Number.isFinite(n) && n >= 0)
    return good ? { ...v, refund: Boolean(v.refund) } : DEFAULT_BAG
  } catch {
    return DEFAULT_BAG
  }
}
