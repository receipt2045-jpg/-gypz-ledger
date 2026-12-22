import { useEffect, useRef, useState } from 'react'
import { useLedgerStore } from '../lib/store'
import { guestNoticeSeen, markGuestNoticeSeen } from '../lib/guest'
import { logStartStep } from '../lib/startEvents'

/**
 * 로그인 없이 쓰는 중 안내 바 (2026-12-12) — 예시 안내 바(PreviewBar)와 같은 자리.
 * 적은 건 이 기기에만 남는다는 걸 늘 보이게 두고, 처음 무언가 적으면 한 번 더 크게 알려 준다.
 * '로그인해야 저장돼요'였는데 실제로는 새로고침해도 남아 말이 어긋났다 (2026-12-22 초보자 검수).
 */
export default function GuestBar({
  onLogin,
  onPreview,
}: {
  onLogin: () => void
  onPreview: () => void
}) {
  const login = () => {
    logStartStep('guest_login_click')
    onLogin()
  }
  return (
    <div className="relative z-50 mx-auto w-full max-w-app px-3 pt-2 lg:max-w-[720px]">
      <div className="flex items-center justify-between gap-2 rounded-card bg-ink py-2 pl-4 pr-2 text-white shadow-lg">
        <div className="min-w-0">
          <p className="truncate text-[13px] font-bold">로그인 없이 쓰는 중이에요</p>
          <p className="truncate text-[11px] text-white/60">이 기기에만 남아요</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            onClick={onPreview}
            className="rounded-full px-2.5 py-1.5 text-[12px] font-bold text-white/70 active:text-white"
          >
            예시 보기
          </button>
          <button
            onClick={login}
            className="rounded-full bg-brand px-3.5 py-2 text-[12.5px] font-bold text-white active:bg-brand-dark"
          >
            로그인
          </button>
        </div>
      </div>
      <GuestSaveNotice onLogin={login} />
    </div>
  )
}

/** 처음 적은 순간 — '저장하려면 로그인' (방문마다 한 번) */
function GuestSaveNotice({ onLogin }: { onLogin: () => void }) {
  // 예시 가계부에서 넘어오면 잠깐 예시 건수가 보인다 — 로그인 없이 쓰는 가계부가 열린 뒤부터만 센다
  const count = useLedgerStore((s) =>
    s.guest
      ? s.confessions.length + s.ledgers.length + s.snapshots.length + s.occasions.length
      : -1,
  )
  const prev = useRef(count)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const before = prev.current
    prev.current = count
    if (before >= 0 && count > before) logStartStep('guest_first_record')
    if (before >= 0 && count > before && !guestNoticeSeen()) {
      markGuestNoticeSeen()
      setOpen(true)
    }
  }, [count])

  if (!open) return null
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="저장 안내"
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40"
    >
      <div className="w-full max-w-app rounded-t-[20px] bg-white px-6 pb-8 pt-6 text-ink">
        <p className="text-[17px] font-bold">이 기기에 적어 뒀어요</p>
        <p className="mt-2 text-[14px] leading-relaxed text-sub">
          새로고침해도 남아 있지만, 다른 기기에선 안 보여요.
          <br />
          로그인하면 적어 둔 기록을 우리집 가계부로 옮기고, 배우자와 같이 볼 수 있어요.
        </p>
        <button
          onClick={() => {
            setOpen(false)
            onLogin()
          }}
          className="mt-5 h-12 w-full rounded-btn bg-brand text-[15px] font-bold text-white active:bg-brand-dark"
        >
          로그인하고 저장하기
        </button>
        <button
          onClick={() => setOpen(false)}
          className="mt-2 h-11 w-full rounded-btn text-[14px] font-bold text-sub"
        >
          계속 써 보기
        </button>
      </div>
    </div>
  )
}
