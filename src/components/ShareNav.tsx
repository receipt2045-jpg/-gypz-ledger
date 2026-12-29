import { useNavigate } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import { SHARE_FORMATS, type ShareFormat } from '../lib/shares'
import { useLedgerStore } from '../lib/store'
import { AppInstallButton } from './AppInstall'

export type ShareNavActive = '전체' | '오늘의 경제' | ShareFormat | null

/**
 * 자료 나눔 · 오늘의 경제 · 자료 글이 같이 쓰는 위 메뉴 (2026-11-30 어피티식).
 * 폰: 이름 한 줄 + 옆으로 넘기는 메뉴 한 줄 / PC: 한 줄. 화면 맨 위에 붙어 따라온다.
 * 앱 안에서 왔으면 왼쪽에 돌아가기 — 자료 나눔 목록은 돈 공부로, 글은 왔던 곳으로.
 */
export default function ShareNav({
  active,
  title = false,
  back = 'history',
}: {
  active: ShareNavActive
  /** 자료 나눔 목록에선 이름이 이 화면 제목(h1) */
  title?: boolean
  back?: 'history' | 'info'
}) {
  const navigate = useNavigate()
  const inApp = useLedgerStore((st) => st.status === 'ready')
  const go = (to: string) => {
    navigate(to)
    window.scrollTo(0, 0)
  }
  const tabs: { label: ShareNavActive; to: string }[] = [
    { label: '전체', to: '/share' },
    { label: '오늘의 경제', to: '/news' },
    ...SHARE_FORMATS.map((f) => ({ label: f, to: `/share?t=${encodeURIComponent(f)}` })),
  ]
  // 2026-12-06 결영: '결영이네 자료 나눔' → '모아불리 MONEY NOTE' (결영이네라는 말은 빼고)
  const name = '모아불리 MONEY NOTE'

  return (
    <div className="sticky top-0 z-20 border-b border-line bg-white/95 backdrop-blur">
      <div className="mx-auto max-w-app px-5 lg:flex lg:max-w-[1080px] lg:items-center lg:gap-10 lg:px-10">
        <div className="flex shrink-0 items-center gap-2 pt-3 lg:py-4">
          {inApp && (
            <button
              onClick={() => (back === 'info' ? go('/info') : window.history.back())}
              aria-label={back === 'info' ? '돈 공부로 돌아가기' : '가계부로 돌아가기'}
              className="-ml-1.5 flex h-8 w-7 items-center justify-center text-sub"
            >
              <ChevronLeft size={21} />
            </button>
          )}
          <button onClick={() => go('/share')} className="text-left">
            {title ? (
              <h1 className="text-[18px] font-extrabold text-brand">{name}</h1>
            ) : (
              <span className="text-[18px] font-extrabold text-brand">{name}</span>
            )}
          </button>
          {/* 앱 받기 (2026-12-30) — 인스타·톡방 링크로 홈을 안 거치고 오는 사람이 많다 */}
          <span className="ml-auto lg:hidden">
            <AppInstallButton />
          </span>
        </div>
        <nav
          aria-label="자료 종류"
          className="no-scrollbar -mx-5 flex gap-5 overflow-x-auto px-5 lg:mx-0 lg:px-0"
        >
          {tabs.map((t) => (
            <button
              key={t.label}
              onClick={() => go(t.to)}
              aria-current={active === t.label ? 'page' : undefined}
              className={`shrink-0 border-b-2 py-3 text-[15px] font-bold transition-colors lg:py-4 ${
                active === t.label
                  ? 'border-ink text-ink'
                  : 'border-transparent text-sub hover:text-ink'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
        <span className="ml-auto hidden shrink-0 lg:block">
          <AppInstallButton />
        </span>
      </div>
    </div>
  )
}
