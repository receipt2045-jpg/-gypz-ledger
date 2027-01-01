/**
 * 새로 배포된 직후 옛 화면을 열어 둔 채로 다른 화면으로 가면 지워진 옛 파일을 찾다가 흰 화면이 된다
 * (2026-11-19 제보). 그럴 땐 새 파일로 한 번만 다시 연다 — 1분 안에 또 나면 무한 새로고침을 막으려 멈춘다.
 *
 * 2027-01-02: 화면을 나눠 받게 되면서, 없는 파일 대신 온 홈페이지 글(HTML)이 4시간 저장된 것도 여기서 버린다
 * (첫 파일은 public/boot-check.js가 같은 일을 한다). 안 버리면 다시 열어도 같은 화면에서 또 막힌다.
 */
const RELOADED_KEY = 'moabuli.reloadedAt'

const isAsset = (u: string) => /\/assets\/[^?#]+\.(js|css)$/.test(u)

/** 이 화면에서 부른 앱 파일 주소 — 오류 글에 적힌 것까지 */
function assetUrls(message = ''): string[] {
  const out = new Set((message.match(/https?:\/\/\S+?\.(?:js|css)/g) ?? []).filter(isAsset))
  try {
    for (const e of performance.getEntriesByType('resource')) if (isAsset(e.name)) out.add(e.name)
  } catch {
    /* 못 읽으면 오류 글에 적힌 것만 */
  }
  return [...out]
}

/** 저장된 것 중 앱 파일이 아닌 것(HTML)만 새로 받아 덮는다 */
export async function dropBadFiles(message = ''): Promise<void> {
  await Promise.all(
    assetUrls(message).map(async (u) => {
      try {
        const r = await fetch(u)
        if (!r.ok || /text\/html/i.test(r.headers.get('content-type') ?? ''))
          await fetch(u, { cache: 'reload' })
      } catch {
        /* 못 받아도 다시 여는 건 그대로 */
      }
    }),
  )
}

/** 잘못 저장된 파일을 버리고 다시 연다. 오래 걸리면 기다리지 않는다 */
export async function reopenFresh(message = ''): Promise<void> {
  await Promise.race([dropBadFiles(message), new Promise((r) => setTimeout(r, 4000))])
  window.location.reload()
}

/** vite:preloadError — 다시 여는 중이면 true */
export function onPreloadError(event: Event & { payload?: Error }, now = Date.now()): boolean {
  // 끊긴 곳에서 새로고침하면 쓰던 화면까지 사라진다 — 그 화면 자리에 안내만 띄운다(lazyPage)
  if (!navigator.onLine) return false
  try {
    if (now - Number(sessionStorage.getItem(RELOADED_KEY) ?? 0) < 60_000) return false
    sessionStorage.setItem(RELOADED_KEY, String(now))
  } catch {
    /* 기록 못 해도 다시 연다 */
  }
  event.preventDefault()
  void reopenFresh(event.payload?.message)
  return true
}
