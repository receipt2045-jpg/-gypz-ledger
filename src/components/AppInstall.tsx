import { useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Download, Share, SquarePlus, X } from 'lucide-react'
import {
  APP_STORE_URL,
  hideInstallStrip,
  installHidden,
  installKind,
  installStripHidden,
  PLAY_URL,
} from '../lib/appInstall'
import { detectInAppBrowser, IN_APP_LABEL, openExternally } from '../lib/inAppBrowser'

const PILL =
  'inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full bg-brand px-3 py-1.5 text-[12.5px] font-bold text-white active:bg-brand-dark'

/** '앱 받기' — 안드로이드·PC는 플레이 스토어, 아이폰은 홈 화면에 추가하는 방법 */
export function AppInstallButton({ className = PILL }: { className?: string }) {
  const [open, setOpen] = useState(false)
  if (installHidden()) return null

  const kind = installKind()
  const label = (
    <>
      <Download size={15} aria-hidden />앱 받기
    </>
  )
  const store = kind === 'ios' ? APP_STORE_URL : PLAY_URL
  if (store)
    return (
      <a
        href={store}
        // 폰은 스토어 앱이 바로 뜨게 그 자리에서, PC는 보던 화면을 두고 새 창으로
        {...(kind === 'pc' ? { target: '_blank', rel: 'noreferrer' } : {})}
        className={className}
      >
        {label}
      </a>
    )
  return (
    <>
      <button onClick={() => setOpen(true)} className={className}>
        {label}
      </button>
      {open && <IosSheet onClose={() => setOpen(false)} />}
    </>
  )
}

/** 홈 맨 위 한 줄 — ✕를 누르면 다시 안 뜬다. PC는 왼쪽 메뉴에 있어서 폰에서만 */
export function AppInstallStrip() {
  const [closed, setClosed] = useState(installStripHidden)
  if (closed || installHidden()) return null
  return (
    <div className="flex items-center gap-2.5 rounded-card bg-card py-2.5 pl-3.5 pr-1.5 shadow-card lg:hidden">
      <img src="/icons/icon-192.png" alt="" className="h-10 w-10 shrink-0 rounded-[10px]" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-bold text-ink">모아불리 앱으로 쓰기</p>
        <p className="truncate text-[12px] text-sub">홈 화면에서 바로 열려요</p>
      </div>
      <AppInstallButton />
      <button
        onClick={() => {
          hideInstallStrip()
          setClosed(true)
        }}
        aria-label="앱 안내 닫기"
        className="flex h-9 w-8 shrink-0 items-center justify-center text-cap active:text-ink"
      >
        <X size={17} />
      </button>
    </div>
  )
}

function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand/10 text-[13px] font-bold text-brand">
        {n}
      </span>
      <span className="text-[14.5px] leading-6 text-ink">{children}</span>
    </li>
  )
}

/** 아이폰 — 앱스토어에 앱이 올라오기 전까지 (lib/appInstall의 APP_STORE_URL) */
function IosSheet({ onClose }: { onClose: () => void }) {
  const inApp = detectInAppBrowser()
  // 위에 붙어 따라오는 메뉴(흐림 효과) 안에서 열면 창이 그 안에 갇힌다 — 화면 맨 바깥에 그린다
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="아이폰 홈 화면에 추가하기"
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-app rounded-t-[20px] bg-white px-6 pb-8 pt-6"
      >
        <div className="flex items-center gap-3">
          <img src="/icons/icon-192.png" alt="" className="h-12 w-12 rounded-[12px]" />
          <div>
            <p className="text-[17px] font-extrabold text-ink">홈 화면에 모아불리 추가하기</p>
            <p className="mt-0.5 text-[13px] text-sub">아이콘을 누르면 앱처럼 바로 열려요</p>
          </div>
        </div>

        {inApp ? (
          <>
            <p className="mt-5 text-[14.5px] leading-relaxed text-ink">
              {IN_APP_LABEL[inApp]} 안에서는 추가할 수 없어요.{' '}
              {inApp === 'kakao'
                ? '사파리로 연 다음 앱 받기를 다시 눌러 주세요.'
                : '화면에 있는 ··· 버튼에서 외부 브라우저로 연 다음 앱 받기를 다시 눌러 주세요.'}
            </p>
            {inApp === 'kakao' && (
              <button
                onClick={() => openExternally(inApp)}
                className="mt-5 h-12 w-full rounded-btn bg-brand text-[15px] font-bold text-white active:bg-brand-dark"
              >
                사파리로 열기
              </button>
            )}
          </>
        ) : (
          <ol className="mt-5 space-y-3">
            <Step n={1}>
              공유 버튼 <Share size={17} className="inline align-[-3px] text-brand" aria-hidden /> 을
              눌러요. 안 보이면 ··· 버튼 안에 있어요.
            </Step>
            <Step n={2}>
              목록에서 <b>홈 화면에 추가</b>{' '}
              <SquarePlus size={17} className="inline align-[-3px] text-brand" aria-hidden /> 를
              눌러요.
            </Step>
            <Step n={3}>
              오른쪽 위 <b>추가</b>를 누르면 끝나요.
            </Step>
          </ol>
        )}

        {!inApp && (
          <p className="mt-4 rounded-btn bg-bg px-3.5 py-3 text-[13px] leading-relaxed text-sub">
            새 아이콘으로 열면 로그인을 한 번 더 해요. 로그인 없이 적어 둔 기록이 있으면 여기서 먼저
            로그인해 주세요.
          </p>
        )}
        <button
          onClick={onClose}
          className="mt-3 h-12 w-full rounded-btn bg-bg text-[15px] font-bold text-ink"
        >
          확인
        </button>
      </div>
    </div>,
    document.body,
  )
}
