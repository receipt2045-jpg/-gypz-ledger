/**
 * 앱에서 시작한 로그인(카카오)이 moabuli.com으로 돌아왔을 때 앱으로 넘겨 준다 (2026-12-21, 아이폰 앱).
 *
 * 아이폰 앱은 앱 안 로그인 창(사파리 화면)에서 카카오 로그인을 한다. 끝나면 Supabase가 moabuli.com/?code=… 로
 * 보내는데, 그 화면은 아직 로그인 창 안이다 → 여기서 앱 주소(moabuli://auth?code=…)로 넘긴다.
 * - 웹의 로그인은 주소 뒤 #access_token=… 으로 돌아오고 ?code= 는 쓰지 않는다. 그래서 ?code= 는 앱에서 온 것이다.
 * - code만으로는 로그인할 수 없다. 로그인을 시작한 앱이 들고 있는 확인 값(PKCE)이 있어야 한다.
 */
export const APP_RETURN_SCHEME = 'moabuli'
export const APP_RETURN = `${APP_RETURN_SCHEME}://auth`

/** 앱으로 넘길 주소. 넘길 게 아니면 null */
export function appReturnUrl(loc: { pathname: string; search: string }): string | null {
  if (loc.pathname !== '/' && loc.pathname !== '/index.html') return null
  const code = new URLSearchParams(loc.search).get('code')
  if (!code) return null
  return `${APP_RETURN}?code=${encodeURIComponent(code)}`
}

/** 앱이 받은 주소에서 code를 꺼낸다. 우리 로그인 주소가 아니면 null */
export function codeFromAppUrl(url: string): string | null {
  if (!url.startsWith(APP_RETURN)) return null
  try {
    return new URL(url).searchParams.get('code')
  } catch {
    return null
  }
}

/** 앱으로 넘기는 화면 — 저절로 넘어가지 않는 폰을 위해 버튼도 둔다 */
export function showAppReturn(target: string, root: HTMLElement): void {
  // code를 주소에 남겨 두지 않는다
  try {
    window.history.replaceState(null, '', '/')
  } catch {
    /* 못 지워도 넘기는 건 그대로 */
  }
  root.innerHTML = ''
  const box = document.createElement('div')
  box.style.cssText =
    'min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;text-align:center;background:#F2F4F6;color:#191F28;font-family:system-ui,sans-serif'
  const title = document.createElement('p')
  title.textContent = '로그인됐어요. 모아불리 앱으로 돌아가요'
  title.style.cssText = 'font-size:18px;font-weight:700;margin:0'
  const go = document.createElement('a')
  go.href = target
  go.textContent = '앱으로 돌아가기'
  go.style.cssText =
    'display:block;width:100%;max-width:320px;padding:16px 0;border-radius:14px;background:#ACCDF6;color:#1F2A37;font-size:16px;font-weight:700;text-decoration:none'
  const web = document.createElement('a')
  web.href = '/'
  web.textContent = '앱이 없어요 — 웹으로 가기'
  web.style.cssText = 'font-size:13px;color:#6B7684;text-decoration:underline'
  box.append(title, go, web)
  root.append(box)
  window.location.href = target
}
