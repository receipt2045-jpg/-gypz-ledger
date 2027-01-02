/**
 * 해시(#) 없이 들어온 주소를 해시 주소로 옮긴다.
 *
 * 앱은 HashRouter라 화면을 # 뒤에서 고른다. 그런데 링크 모음 서비스(인포크링크 등)나 일부 앱은
 * 주소의 #을 떼거나 %23으로 바꿔서 연다(2026-09-30 제보: moabuli.com/#/leave가 로그인 화면으로 열림).
 *   moabuli.com/leave          → moabuli.com/#/leave
 *   moabuli.com/%23/leave?s=…  → moabuli.com/#/leave?s=…
 *   moabuli.com/gift-guide#/   → moabuli.com/#/gift-guide  (뒤에 빈 #이 붙어도 첫 화면으로 가지 않게, 2027-01-02)
 *   moabuli.com/leave#/leave?s=… → moabuli.com/#/leave?s=…   (# 뒤에 화면이 있으면 그쪽이 먼저)
 * 옮길 게 없으면 null.
 */
export function hashFromPath(pathname: string, search: string, hash: string): string | null {
  // 로그인하고 돌아온 값(#access_token=… · #error=…)은 그대로 둬야 로그인이 된다
  if (/^#[^/]*=/.test(hash)) return null
  let path: string
  try {
    path = decodeURIComponent(pathname)
  } catch {
    path = pathname
  }
  path = path.replace(/^\/#/, '')
  if (path === '' || path === '/' || path === '/index.html') return null
  if (/^#\/./.test(hash)) return `/${search}${hash}`
  if (!path.startsWith('/')) path = `/${path}`
  return `/#${path}${search}`
}
