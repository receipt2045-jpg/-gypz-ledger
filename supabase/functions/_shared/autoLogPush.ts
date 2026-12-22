// 결제가 자동으로 적히면 그 사람 폰에 띄우는 알림 (2026-12-23 결영 "안드로이드는 지금 넣어")
// Edge Function auto-log가 쓰고, vitest로 검사한다. 제목 끝 '원 적었어요'는 autoLogParse의 NOT_PAYMENT와 맞춘다 —
// 폰 자동화 앱이 모든 앱 알림을 보내게 해 두면 이 알림이 다시 결제로 들어올 수 있어서.
import type { FcmMessage } from './fcm.ts'

/** 카테고리는 넣지 않는다 — 그 집 카테고리는 앱이 적을 때 맞추므로 알림과 다를 수 있다. 누르면 보인다 */
export function autoLogPush(
  item: { amount: number; merchant: string; pay: string },
  id: string,
): FcmMessage {
  const won = `${item.amount.toLocaleString('ko-KR')}원 적었어요`
  const pay = item.pay && item.pay !== item.merchant ? `${item.pay} · ` : ''
  return {
    title: item.merchant ? `${item.merchant} ${won}` : won,
    body: `${pay}누르면 고치거나 되돌릴 수 있어요`,
    path: `/?auto=${id}`,
  }
}
