/**
 * 화면을 어디서 불러왔는지에 따라 주소를 맞춘다 (2026-12-18, 아이폰 앱 준비).
 *
 * 웹과 지금 안드로이드 앱은 화면을 moabuli.com에서 불러온다 → 주소가 그대로 moabuli.com이다.
 * 아이폰 앱(과 나중의 안드로이드 앱)은 화면 파일을 앱 안에 담는다 → 주소가 capacitor://localhost,
 * https://localhost가 된다. 그러면
 *  - 남에게 보내는 링크·메일 인증 링크가 localhost로 만들어지고
 *  - 칼럼 본문·썸네일처럼 앱을 낸 뒤에도 새로 올라오는 파일을 앱 안에서 찾다가 못 찾는다.
 * 그래서 '앱에 담긴 화면'일 때만 moabuli.com 주소를 붙인다. 웹은 예전 그대로다.
 */
import { Capacitor } from '@capacitor/core'

export const SITE = 'https://moabuli.com'
export const OUR_HOSTS = new Set(['moabuli.com', 'www.moabuli.com'])

/** 앱 안에 담긴 화면인가 (앱이면서 주소가 moabuli.com이 아닐 때) */
export function bundledApp(origin?: string): boolean {
  // 앱이 아니면 window를 보지 않는다 — 배포할 때 화면을 미리 그리는 곳(src/prerender.tsx)엔 window가 없다
  if (!Capacitor.isNativePlatform()) return false
  try {
    return !OUR_HOSTS.has(new URL(origin ?? window.location.origin).hostname)
  } catch {
    return true
  }
}

/** 남에게 보내거나 메일로 돌아올 주소의 앞부분 — 앱에 담긴 화면이면 moabuli.com */
export function publicOrigin(): string {
  return bundledApp() ? SITE : window.location.origin
}

/** 앱을 낸 뒤에도 바뀌는 파일(칼럼 본문·사진, 썸네일) — 앱에 담긴 화면이면 moabuli.com에서 받는다 */
export function siteFile(path: string): string {
  return bundledApp() && path.startsWith('/') ? SITE + path : path
}

/** 앱 화면이 아니라 따로 만든 페이지(원팀·책·달력·안내·개인정보 html 등) — 앱 밖 브라우저로 연다 */
function staticPage(pathname: string): boolean {
  return /^\/(oneteam|book|calendar|guide)(\/|$)/.test(pathname) || /\.[a-z0-9]+$/i.test(pathname)
}

/**
 * moabuli.com 주소를 앱 안 화면 경로(#/ 뒤)로 바꾼다. 우리 주소가 아니거나 따로 만든 페이지면 null.
 *   https://moabuli.com/#/column/1        → /column/1
 *   https://moabuli.com/column/1          → /column/1
 *   https://moabuli.com/auth/confirm?t=x  → /auth/confirm?t=x
 *   https://moabuli.com/                  → /
 */
export function appRouteOf(href: string): string | null {
  let u: URL
  try {
    u = new URL(href)
  } catch {
    return null
  }
  if ((u.protocol !== 'https:' && u.protocol !== 'http:') || !OUR_HOSTS.has(u.hostname)) return null
  // 빈 #/ 는 화면이 아니다 — 앞 주소를 본다 (pathToHash와 같은 규칙)
  if (/^#\/./.test(u.hash)) return u.hash.slice(1)
  if (staticPage(u.pathname)) return null
  let path = u.pathname
  try {
    path = decodeURIComponent(path)
  } catch {
    /* 그대로 쓴다 */
  }
  if (path.startsWith('/#/')) return path.slice(2) + u.search
  return (path === '' ? '/' : path) + u.search
}
