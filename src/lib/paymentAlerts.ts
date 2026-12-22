/**
 * 안드로이드 앱이 카드·페이 결제 알림을 직접 읽는 기능의 창구 (2026-12-23 결영: MacroDroid 없이).
 * 읽고 보내고 '적었어요 [수정][되돌리기]'를 띄우는 건 android의 PaymentListener·PaymentAlerts가 한다.
 * 이 플러그인은 1.3.0 앱부터 있다 — 웹·아이폰·옛 앱에서는 paymentAlertsSupported()가 false다.
 */
import { Capacitor, registerPlugin } from '@capacitor/core'
import { issueAutoLogKey, revokeAutoLogKey } from './autoLog'

export interface PaymentAlertsStatus {
  /** 폰 설정에서 '알림 읽기'를 허용했는지 */
  allowed: boolean
  /** 모아불리에서 동의하고 켰는지 */
  on: boolean
  /** 읽는 앱 가운데 이 폰에 깔린 것 */
  apps: string[]
}

const PaymentAlerts = registerPlugin<{
  status(): Promise<PaymentAlertsStatus>
  turnOn(o: { key: string }): Promise<void>
  turnOff(): Promise<void>
  openSettings(): Promise<void>
}>('PaymentAlerts')

export function paymentAlertsSupported(): boolean {
  return Capacitor.getPlatform() === 'android' && Capacitor.isPluginAvailable('PaymentAlerts')
}

export const paymentAlertsStatus = () => PaymentAlerts.status()
export const openPaymentAlertsSettings = () => PaymentAlerts.openSettings()

/** 동의한 뒤에만 부른다. 새 키를 만들어 이 폰에 넣는다(예전에 연결한 주소는 끝난다) */
export async function turnOnPaymentAlerts(householdId: string): Promise<void> {
  await PaymentAlerts.turnOn({ key: await issueAutoLogKey(householdId) })
}

/** 폰부터 끈다 — 인터넷이 안 돼 서버 키를 못 지워도 이 폰은 더 읽지 않는다 */
export async function turnOffPaymentAlerts(): Promise<void> {
  await PaymentAlerts.turnOff()
  await revokeAutoLogKey()
}

/** 로그아웃·탈퇴 전에 — 다음에 로그인한 사람의 결제가 이 사람 가계부로 가지 않게 */
export async function forgetPaymentAlerts(): Promise<void> {
  if (!paymentAlertsSupported()) return
  try {
    if ((await PaymentAlerts.status()).on) await turnOffPaymentAlerts()
  } catch (err) {
    console.warn('[payment] 끄기', err)
  }
}
