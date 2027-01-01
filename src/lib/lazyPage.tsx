import { useEffect, useState, type ComponentType } from 'react'
import { reopenFresh } from './chunkReload'

/**
 * 화면을 들어갈 때 받는다 (2027-01-02 점검 화면-16 — 모든 화면이 파일 하나라 첫 화면이 늦었다).
 * React.lazy 대신 직접 둔 이유: 한 번 받은 화면은 깜빡임 없이 바로 그리고, 못 받았을 때
 * (지하철처럼 끊긴 곳) 앱 전체를 오류 화면으로 바꾸지 않고 그 자리에서 다시 열게 하려고.
 */
export type LazyPage<P> = ComponentType<P> & { preload: () => Promise<void> }

export function lazyPage<P extends object>(
  load: () => Promise<{ default: ComponentType<P> }>,
): LazyPage<P> {
  let ready: ComponentType<P> | null = null
  const preload = async () => {
    if (ready) return
    const mod = await load()
    // 새 파일로 다시 여는 중이면(chunkReload) 빈 값이 온다 — 곧 새로고침되니 기다리는 화면 그대로 둔다
    if (mod?.default) ready = mod.default
  }

  function Page(props: P) {
    const [, redraw] = useState(0)
    const [failed, setFailed] = useState(false)
    useEffect(() => {
      if (ready) return
      let alive = true
      preload().then(
        () => alive && redraw((n) => n + 1),
        (e: unknown) => {
          console.error('[lazyPage] 화면을 못 받음', e)
          if (alive) setFailed(true)
        },
      )
      return () => {
        alive = false
      }
    }, [])
    const Ready = ready
    if (Ready) return <Ready {...props} />
    return failed ? <PageFailed /> : <PageLoading />
  }
  Page.preload = preload
  return Page
}

function PageLoading() {
  return (
    <div className="flex min-h-[60vh] w-full items-center justify-center" role="status">
      <div className="h-8 w-8 animate-spin rounded-full border-[3px] border-line border-t-brand" />
      <span className="sr-only">화면을 여는 중이에요</span>
    </div>
  )
}

function PageFailed() {
  return (
    <div className="flex min-h-[60vh] w-full items-center justify-center px-6">
      <div className="w-full max-w-[360px] rounded-card bg-card p-6 text-center shadow-card">
        <p className="text-[17px] font-bold text-ink">화면을 못 불러왔어요</p>
        <p className="mt-2 text-[14px] leading-relaxed text-sub">
          인터넷이 연결됐는지 보고
          <br />
          다시 열어 주세요.
        </p>
        <button
          onClick={() => void reopenFresh()}
          className="mt-5 h-12 w-full rounded-btn bg-brand text-[15px] font-bold text-white active:bg-brand-dark"
        >
          다시 열기
        </button>
      </div>
    </div>
  )
}

/** 첫 화면이 뜬 뒤 한가할 때 자주 쓰는 화면을 미리 받는다 — 누르면 바로 열리고, 끊긴 곳에서도 열린다 */
export function preloadWhenIdle(pages: { preload: () => Promise<void> }[]) {
  const saveData = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData
  if (!import.meta.env.PROD || saveData) return
  const run = async () => {
    for (const p of pages) {
      if (!navigator.onLine) return
      await p.preload().catch(() => undefined)
    }
  }
  setTimeout(() => void run(), 2500)
}
