// 결제 알림 바로 적기 (2026-12-20) — 앱이 열려 있으면 들어올 때·다시 볼 때·1분마다 확인함을 비워 가계부에 적는다
import { useEffect } from 'react'
import { useLedgerStore } from '../lib/store'
import { applyAutoLog, useAutoLogNotice } from '../lib/autoLogApply'

export function AutoLogRunner() {
  const hid = useLedgerStore((s) => s.householdId)
  const memberNo = useLedgerStore((s) => s.memberNo)
  const ready = useLedgerStore((s) => s.status === 'ready')
  useEffect(() => {
    if (!hid || !memberNo || !ready) return
    const run = () => {
      if (document.visibilityState === 'visible') void applyAutoLog().catch(() => {})
    }
    run()
    const t = window.setInterval(run, 60_000)
    document.addEventListener('visibilitychange', run)
    return () => {
      window.clearInterval(t)
      document.removeEventListener('visibilitychange', run)
    }
  }, [hid, memberNo, ready])
  return null
}

/** '결제 알림으로 N건 적었어요' — 기록 화면·홈 위에 */
export function AutoLogNotice() {
  const items = useAutoLogNotice((s) => s.items)
  const clear = useAutoLogNotice((s) => s.clear)
  const profile = useLedgerStore((s) => s.profile)
  if (!items.length) return null
  const names = [profile.member1Name || '남편', profile.member2Name || '아내']
  const who = [...new Set(items.map((x) => x.memberNo))].map((n) => names[n - 1]).join('·')
  return (
    <div className="rounded-card border border-brand/30 bg-brand/5 px-4 py-3">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[14px] font-bold text-ink">
          결제 알림으로 {items.length}건 적었어요 <span className="text-sub">({who})</span>
        </p>
        <button
          onClick={clear}
          className="shrink-0 text-[13px] font-bold text-brand"
          aria-label="알림 기록 안내 닫기"
        >
          확인
        </button>
      </div>
      <ul className="mt-1 space-y-0.5 text-[12.5px] text-sub">
        {items.slice(-5).map((x) => (
          <li key={x.id}>
            {x.label} {x.amount.toLocaleString('ko-KR')}원 · {x.category}
          </li>
        ))}
      </ul>
      <p className="mt-1 text-[11.5px] text-cap">
        틀린 건 기록 목록에서 눌러 고치거나 지울 수 있어요. 취소 알림이 오면 저절로 지워요
      </p>
    </div>
  )
}
