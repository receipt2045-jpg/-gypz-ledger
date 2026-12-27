import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Check, Eye, Share2 } from 'lucide-react'
import {
  fetchShareViews,
  recordShareView,
  shareItem,
  shareOfPath,
  viewsLabel,
} from '../lib/shareViews'

/**
 * 자료 화면 맨 아래에 붙는 바 (2026-11-21) — 몇 명이 봤는지 + 이 자료 공유하기.
 * 자료마다 화면 짜임이 달라서 페이지마다 붙이지 않고, 주소가 자료면 여기 하나로 띄운다.
 * 자료를 열면 본 사람으로 한 번 센다.
 */
export default function ShareDock() {
  const { pathname } = useLocation()
  const item = shareOfPath(pathname)
  const [views, setViews] = useState<number | undefined>(undefined)
  const [done, setDone] = useState<'copied' | null>(null)

  useEffect(() => {
    setDone(null)
    if (!item) return
    recordShareView(item.slug)
    let alive = true
    void fetchShareViews().then((c) => alive && setViews(c[item.slug]))
    return () => {
      alive = false
    }
  }, [item])

  // 부부 연말회고는 배우자에게 보내는 버튼과 헷갈려서 바를 띄우지 않는다 (2026-12-27)
  if (!item || item.slug === 'year-review') return null
  // 아래 탭이 있는 화면(계산기)에선 폰에서 화면 끝에 붙인다 — 떠 있으면 탭 전체를 덮어 다른 메뉴로 못 갔다 (2026-12-22)
  const inTabs = /^\/(calc|info)\//.test(pathname)
  const label = viewsLabel(views)

  const share = async () => {
    const r = await shareItem(item)
    if (r === 'copied') {
      setDone('copied')
      setTimeout(() => setDone(null), 2000)
    }
  }

  return (
    <>
      {/* 바에 글 끝이 가려지지 않게 */}
      <div aria-hidden className={inTabs ? 'hidden h-20 lg:block' : 'h-20'} />
      <div
        className={
          inTabs ? '-mt-20 pb-[calc(84px+env(safe-area-inset-bottom))] lg:m-0 lg:p-0' : undefined
        }
      >
        <div
          className={`border-t border-line bg-white/95 backdrop-blur ${
            inTabs
              ? 'relative mx-auto max-w-app lg:fixed lg:inset-x-0 lg:bottom-0 lg:z-40 lg:max-w-none'
              : 'fixed inset-x-0 bottom-0 z-40 pb-[env(safe-area-inset-bottom)]'
          }`}
        >
          <div className="mx-auto flex max-w-app items-center gap-3 px-5 py-3 lg:max-w-[720px]">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-bold text-ink">도움 됐다면 공유해 주세요</p>
              <p className="flex items-center gap-1 text-[12px] text-cap">
                {label ? (
                  <>
                    <Eye size={13} /> {label}이 봤어요
                  </>
                ) : (
                  '카톡·인스타로 바로 보내요'
                )}
              </p>
            </div>
            <button
              onClick={() => void share()}
              className="flex h-11 shrink-0 items-center gap-1.5 rounded-btn bg-ink px-4 text-[14px] font-bold text-white active:opacity-90"
            >
              {done ? <Check size={16} /> : <Share2 size={16} />}
              {done ? '링크 복사됨' : '공유하기'}
            </button>
          </div>
        </div>
      </div>
    </>
  )
}
