/**
 * 그로블 결제 링크 (2026-12-15 결영: "상세페이지는 모아불리에, 결제만 그로블에서 링크 받아와")
 * 상세는 moabuli.com, 결제는 그로블 결제창. 결제가 끝나면 그로블이 아래 '이동 페이지'로 보낸다.
 *  - 기본 상담 pxFS39 → /consult/apply?plan=basic
 *  - 프리미엄 상담 AMm86y → /consult/apply?plan=premium (100만 원이라 그로블 확인 뒤 판매)
 *  - 원팀 7기 AHvm6y(99만)·얼리버드 x7vBcK(89만, 3자리) → /oneteam/thanks (상세는 public/oneteam/)
 */
import { Capacitor } from '@capacitor/core'

/**
 * 아이폰 앱에서는 결제 버튼을 보이지 않는다 (2026-12-20, 애플 심사 3.1 — 앱 밖 결제로 보내는 버튼이 있으면 반려).
 * 웹과 안드로이드 앱은 예전 그대로다.
 */
export function payHidden(): boolean {
  return Capacitor.getPlatform() === 'ios'
}

/**
 * 원팀프로젝트 홍보(카드·띠·추천)도 아이폰 앱에서는 보이지 않는다 (2026-12-20).
 * 누르면 앱 밖 브라우저로 원팀 상세(결제 버튼 있음)가 열려서 같은 심사 기준에 걸린다.
 */
export const oneteamHidden = payHidden

export const GROBLE_PAY = {
  consultBasic: 'https://www.groble.im/payment/pxFS39',
  consultPremium: 'https://www.groble.im/payment/AMm86y',
  oneteam: 'https://www.groble.im/payment/AHvm6y',
  /** 7기 얼리버드 89만, 3자리 (2026-12-15 결영 "얼리버드 걸어줘") — 페이지엔 public/oneteam/index.html 에 직접 */
  oneteamEarly: 'https://www.groble.im/payment/x7vBcK',
} as const

/** 책·워크북 「통장 안 합친 신혼부부입니다」 상세페이지 (public/book/). 전자책 링크는 모두 여기로 (2026-12-31 결영) */
export const BOOK_PAGE = 'https://moabuli.com/book'

/** 무료 전자책 「통장 합치지 마세요, 돈관리는 함께 하세요」 0원 상품 (2026-12-25) — 이제 이 주소로 보내지 않는다. 원고에 남아 있으면 알아보는 데만 쓴다 */
export const FREE_EBOOK_PAGE = 'https://www.groble.im/products/Rt9NzG'

/** 원팀 상세페이지 (예전 oneteamm.netlify.app 에서 옮겨 옴) */
export const ONETEAM_PAGE = 'https://moabuli.com/oneteam/'
