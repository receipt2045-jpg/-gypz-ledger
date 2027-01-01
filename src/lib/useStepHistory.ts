import { useEffect, useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom'

const stepOf = (state: unknown): number => {
  const n = (state as { step?: unknown } | null)?.step
  return typeof n === 'number' && n > 0 ? n : 0
}

/**
 * 주소가 안 바뀌는 단계 화면(소비 기록·정산)에서 뒤로 밀면 한 단계만 돌아가게 (2027-01-02 점검).
 * 화면의 단계(depth)가 기준이고, 브라우저 기록은 거기에 맞춘다.
 * - 단계가 늘면 기록을 한 칸씩 쌓는다
 * - 화면 안 '뒤로' 버튼·저장으로 단계가 줄면 쌓은 기록도 그만큼 되돌린다 — 안 그러면 뒤로 가기가 헛돈다
 * - 뒤로 밀거나 폰 뒤로 버튼을 누르면 onBack(돌아갈 단계)
 * 첫 단계(0)에서는 아무것도 쌓지 않아 원래대로 이 화면을 나간다.
 */
export function useStepHistory(depth: number, onBack: (to: number) => void) {
  const location = useLocation()
  const navigate = useNavigate()
  const type = useNavigationType()
  const at = stepOf(location.state)
  const seen = useRef(location.key)
  /** 우리가 되돌리는 중인 칸 — 사람이 뒤로 간 것과 가르려고 */
  const returning = useRef<number | null>(null)
  const done = useRef('')
  const back = useRef(onBack)
  back.current = onBack

  useEffect(() => {
    const tag = `${location.key}:${depth}`
    if (done.current === tag) return
    done.current = tag
    const moved = seen.current !== location.key
    seen.current = location.key
    if (moved && type === 'POP') {
      const ours = returning.current === at
      returning.current = null
      if (!ours && at < depth) {
        back.current(at)
        return
      }
    }
    if (returning.current !== null || at === depth) return
    if (at > depth) {
      // 앞으로 밀어서 온 것도 여기 — 내용이 없는 단계라 제자리로
      returning.current = depth
      navigate(depth - at)
      return
    }
    const base = (location.state ?? {}) as object
    for (let step = at + 1; step <= depth; step++)
      navigate({ pathname: location.pathname, search: location.search }, { state: { ...base, step } })
  }, [at, depth, location, navigate, type])
}

/**
 * 단계가 바뀔 때마다 맨 위부터 보이게 — 내려간 채 열리면 첫 줄이 제목 뒤에 숨는다.
 * 기록을 되돌릴 때 브라우저가 옛 자리로 내리지 않게, 이 화면에 있는 동안만 자리 기억을 끈다.
 */
export function useStepScroll(screen: string | number) {
  const { key } = useLocation()
  useLayoutEffect(() => {
    window.history.scrollRestoration = 'manual'
  }, [key])
  useEffect(
    () => () => {
      window.history.scrollRestoration = 'auto'
    },
    [],
  )
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [screen])
}
