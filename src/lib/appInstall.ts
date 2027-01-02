/**
 * 앱 받기 (2026-12-30 결영: "웹사이트에 어플로 다운받을 수 있는 바로가기 아이콘 넣어줘").
 * 안드로이드·PC → 플레이 스토어, 아이폰 → '홈 화면에 추가' 안내.
 * 앱스토어에 앱이 올라오면 APP_STORE_URL만 채운다 — 아이폰 버튼도 스토어로 바로 간다.
 */
import { isNative } from './native'

export const PLAY_URL = 'https://play.google.com/store/apps/details?id=moabuli.app'
export const APP_STORE_URL = ''

export type InstallKind = 'ios' | 'android' | 'pc'

export function installKind(
  ua = navigator.userAgent,
  touchPoints = navigator.maxTouchPoints,
): InstallKind {
  if (/android/i.test(ua)) return 'android'
  if (/iphone|ipad|ipod/i.test(ua)) return 'ios'
  // 아이패드 사파리는 맥이라고 알려 온다 — 맥은 손가락으로 누를 수 없다
  if (/macintosh/i.test(ua) && touchPoints > 1) return 'ios'
  return 'pc'
}

/** 이미 앱(또는 홈 화면에 추가한 아이콘)으로 보는 중이면 어디에도 안 보인다 */
export function installHidden(): boolean {
  if (typeof window === 'undefined') return false // 배포할 때 미리 그리는 화면 (src/prerender.tsx)
  return (
    isNative() ||
    !!window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

const HIDE_KEY = 'moabuli.installStripHidden'

export function installStripHidden(): boolean {
  try {
    return localStorage.getItem(HIDE_KEY) === '1'
  } catch {
    return false
  }
}

export function hideInstallStrip(): void {
  try {
    localStorage.setItem(HIDE_KEY, '1')
  } catch {
    /* 저장이 막힌 브라우저 — 이번 화면에서만 닫힌다 */
  }
}
