import { useState } from 'react'
import { useLedgerStore } from '../lib/store'
import { clearGuestData, guestRecordCount, guestToHousehold, readGuestData } from '../lib/guest'
import { putSpend } from '../lib/monthlySpends'
import { rememberGuest } from '../lib/preview'

/**
 * 로그인 전에 적어 둔 기록 옮기기 (2026-12-12) — 로그인 없이 쓰다가 로그인한 사람에게 한 번.
 * 이미 쓰던 집이 다른 기기에서 적어 둔 걸 모르고 섞이지 않게, 옮길지 먼저 묻는다.
 */
export default function GuestImportSheet() {
  const [guest] = useState(readGuestData)
  const count = guestRecordCount(guest)
  const [phase, setPhase] = useState<'ask' | 'done' | 'hidden'>(() => {
    if (count > 0) return 'ask'
    // 적은 게 없으면 조용히 정리만
    clearGuestData()
    rememberGuest(false)
    return 'hidden'
  })

  if (phase === 'hidden' || !guest) return null

  const finish = () => {
    clearGuestData()
    rememberGuest(false)
  }

  const move = () => {
    const st = useLedgerStore.getState()
    const plan = guestToHousehold(guest, st.exportData(), st.memberNo ?? 1)
    for (const c of plan.categories) st.addCategory(c.group, c.name)
    if (plan.monthStartDay) st.updateProfile({ monthStartDay: plan.monthStartDay })
    for (const l of plan.ledgers) st.saveLedger(l)
    for (const sn of plan.snapshots) st.saveSnapshot(sn)
    for (const o of plan.occasions) st.addOccasion(o)
    for (const c of plan.confessions) st.addConfession(c)
    if (plan.monthlySpends.length)
      st.changeMonthlySpends((list) => plan.monthlySpends.reduce((l, r) => putSpend(r)(l), list))
    finish()
    setPhase('done')
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="로그인 전 기록 옮기기"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40"
    >
      <div className="w-full max-w-app rounded-t-[20px] bg-white px-6 pb-8 pt-6 text-ink">
        {phase === 'done' ? (
          <>
            <p className="text-[17px] font-bold">우리집 가계부에 옮겼어요</p>
            <p className="mt-2 text-[14px] text-sub">이제 적는 건 바로 저장돼요.</p>
            <button
              onClick={() => setPhase('hidden')}
              className="mt-5 h-12 w-full rounded-btn bg-brand text-[15px] font-bold text-white"
            >
              확인
            </button>
          </>
        ) : (
          <>
            <p className="text-[17px] font-bold">
              로그인 전에 적은 기록이 <span className="tnum">{count}</span>건 있어요
            </p>
            <p className="mt-2 text-[14px] leading-relaxed text-sub">
              우리집 가계부로 옮길까요? 이미 정산·자산을 적어 둔 달은 그대로 두고, 소비 기록은
              더해요.
            </p>
            <button
              onClick={move}
              className="mt-5 h-12 w-full rounded-btn bg-brand text-[15px] font-bold text-white active:bg-brand-dark"
            >
              옮기기
            </button>
            <button
              onClick={() => {
                finish()
                setPhase('hidden')
              }}
              className="mt-2 h-11 w-full rounded-btn text-[14px] font-bold text-sub"
            >
              옮기지 않고 지우기
            </button>
          </>
        )}
      </div>
    </div>
  )
}
