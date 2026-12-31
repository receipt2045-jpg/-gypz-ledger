/**
 * 앱 껍데기 동작 (2026-10-31, 하이브리드 1단계). 웹에선 아무것도 하지 않는다.
 * - 폰 뒤로가기: 앱 안 이전 화면, 첫 화면이면 앱 닫기
 * - 메일 링크 등으로 moabuli.com 주소가 앱을 열면 그 화면으로
 * - 원팀·상담 신청서·카톡 같은 바깥 링크는 앱 밖 브라우저로
 * - 화면을 앱에 담은 앱(아이폰, 2026-12-18~)은 moabuli.com 링크를 웹사이트로 넘어가지 않고 앱 안 화면으로
 */
import { Capacitor } from '@capacitor/core'
import { App } from '@capacitor/app'
import { Browser } from '@capacitor/browser'
import { APP_RETURN } from './appReturn'
import { isNative } from './native'
import { OUR_HOSTS, appRouteOf, bundledApp } from './site'

export function isExternalUrl(href: string, origin = window.location.origin): boolean {
  let u: URL
  try {
    u = new URL(href, origin)
  } catch {
    return false
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return false
  // 원팀 상세(moabuli.com/oneteam/)·책 상세(moabuli.com/book)는 앱 화면이 아니라 따로 만든 페이지라 앱 밖 브라우저로 (2026-12-15)
  if (OUR_HOSTS.has(u.hostname) && /^\/(oneteam|book)(\/|$)/.test(u.pathname)) return true
  if (u.origin === origin) return false
  return !OUR_HOSTS.has(u.hostname)
}

/** 앱 링크로 들어온 주소가 우리 사이트(http/https + moabuli.com)인지 */
export function isOurUrl(href: string): boolean {
  try {
    const u = new URL(href)
    return (u.protocol === 'https:' || u.protocol === 'http:') && OUR_HOSTS.has(u.hostname)
  } catch {
    return false
  }
}

function openOutside(url: string): void {
  Browser.open({ url }).catch((err) => console.error('[nativeShell] 바깥 브라우저 열기 실패', url, err))
}

/** 앱에 담긴 화면에서 moabuli.com 링크를 앱 안 화면으로 연다. 그렇게 했으면 true */
function routeInside(href: string): boolean {
  if (!bundledApp()) return false
  const route = appRouteOf(href)
  if (route === null) return false
  window.location.hash = route
  return true
}

/** 앱 밖 브라우저로 열 주소인가 — 앱에 담긴 화면이면 moabuli.com의 따로 만든 페이지(원팀·달력 등)도 */
function goesOutside(href: string): boolean {
  return isExternalUrl(href) || (bundledApp() && isOurUrl(href))
}

function listen<T>(register: () => Promise<T>, name: string): void {
  register().catch((err) => console.error(`[nativeShell] ${name} 리스너 등록 실패`, err))
}

let installed = false

export function installNativeShell(): void {
  if (!isNative() || installed) return
  installed = true

  // 아이폰: 아래 탭 막대가 홈 막대와 겹치지 않게 — viewport-fit=cover여야 env(safe-area-inset-bottom)이 값을 준다 (2026-12-20)
  if (Capacitor.getPlatform() === 'ios') {
    document
      .querySelector('meta[name="viewport"]')
      // maximum-scale=1은 main.tsx가 아이폰에 넣는 값 — 입력칸을 누를 때 저절로 확대되지 않게
      ?.setAttribute('content', 'width=device-width, initial-scale=1.0, maximum-scale=1.0, viewport-fit=cover')
  }

  listen(
    () =>
      App.addListener('backButton', ({ canGoBack }) => {
        if (canGoBack) window.history.back()
        else App.exitApp().catch((err) => console.error('[nativeShell] 앱 닫기 실패', err))
      }),
    'backButton',
  )

  listen(
    () =>
      App.addListener('appUrlOpen', ({ url }) => {
        // 앱 로그인이 돌아오는 주소(moabuli://auth)는 로그인 쪽(kakaoLogin.ts)이 받는다
        if (url.startsWith(APP_RETURN)) return
        if (!isOurUrl(url)) console.warn('[nativeShell] 우리 주소가 아니라 무시한 앱 링크', url)
        else if (routeInside(url)) return
        else if (bundledApp()) openOutside(url)
        else window.location.href = url
      }),
    'appUrlOpen',
  )

  document.addEventListener(
    'click',
    (e) => {
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!a) return
      if (routeInside(a.href)) {
        e.preventDefault()
        return
      }
      if (!goesOutside(a.href)) return
      e.preventDefault()
      openOutside(a.href)
    },
    true,
  )

  const open = window.open.bind(window)
  window.open = (url?: string | URL, target?: string, features?: string) => {
    const href = url?.toString() ?? ''
    if (href && routeInside(href)) return null
    if (href && goesOutside(href)) {
      openOutside(href)
      // 주의: 바깥 주소는 null을 돌려준다(새 창이 아니라 앱 밖 브라우저로 열었다는 뜻).
      // 호출하는 쪽이 null을 "팝업 차단"으로 읽고 location.href로 되돌리면 웹뷰가 우리 화면을 떠난다.
      return null
    }
    return open(url, target, features)
  }
}
