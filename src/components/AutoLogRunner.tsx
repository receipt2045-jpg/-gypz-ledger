// 결제 알림 바로 적기 (2026-12-20) — 앱이 열려 있으면 들어올 때·다시 볼 때·1분마다 확인함을 비워 가계부에 적는다
import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useLedgerStore } from '../lib/store'
import {
  applyAutoLog,
  showAutoLogged,
  useAutoLogNotice,
  type AutoLogged,
} from '../lib/autoLogApply'
import { visibleCategories } from '../lib/constants'
import { NumberCell, SelectCell } from './SheetCells'

export function AutoLogRunner() {
  const hid = useLedgerStore((s) => s.householdId)
  const memberNo = useLedgerStore((s) => s.memberNo)
  const ready = useLedgerStore((s) => s.status === 'ready')
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  // '적었어요' 알림을 누르면 /?auto=<기록 id>로 들어온다 (2026-12-23)
  const query = new URLSearchParams(search)
  const tapped = query.get('auto')
  const edit = query.get('edit') === '1'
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

  useEffect(() => {
    if (!tapped || !hid || !memberNo || !ready) return
    void applyAutoLog()
      .catch(() => {})
      .then(() => showAutoLogged(tapped))
      .then((found) => {
        if (found && edit) useAutoLogNotice.getState().setEdit(tapped)
      })
      // 주소에서 지워 둔다 — 새로고침해도 같은 안내가 또 뜨지 않게
      .finally(() => navigate(pathname, { replace: true }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tapped, hid, memberNo, ready])
  return null
}

/** '결제 알림으로 N건 적었어요' — 기록 화면·홈 위에. 여기서 바로 고치고 되돌린다 (2026-12-23) */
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
      <ul className="mt-1.5 space-y-1.5">
        {items.slice(-5).map((x) => (
          <LoggedRow key={x.id} item={x} />
        ))}
      </ul>
      <p className="mt-1.5 text-[11.5px] text-cap">취소 알림이 오면 저절로 지워요</p>
    </div>
  )
}

const BTN = 'h-9 shrink-0 rounded-btn bg-white px-2.5 text-[12.5px] font-bold active:bg-line'

function LoggedRow({ item }: { item: AutoLogged }) {
  // 고친 값이 바로 보이게 가계부에 있는 기록을 읽는다
  const c = useLedgerStore((s) => s.confessions.find((x) => x.id === item.id))
  const all = useLedgerStore((s) => s.categories)
  const childNames = useLedgerStore((s) => s.profile.childNames)
  const update = useLedgerStore((s) => s.updateConfession)
  const remove = useLedgerStore((s) => s.removeConfession)
  const open = useAutoLogNotice((s) => s.editId === item.id)
  const setEdit = useAutoLogNotice((s) => s.setEdit)
  if (!c)
    return (
      <li className="text-[12.5px] text-cap">
        {item.label} {item.amount.toLocaleString('ko-KR')}원 · 되돌렸어요
      </li>
    )
  const cats = visibleCategories(all, childNames)
  const options = (['variable', 'fixed'] as const).flatMap((kind) =>
    cats[kind].map((name) => ({
      value: `${kind}:${name}`,
      label: name,
      group: kind === 'variable' ? '변동지출' : '고정지출',
    })),
  )
  const now = `${c.kind}:${c.category}`
  if (!options.some((o) => o.value === now))
    options.unshift({ value: now, label: c.category, group: '지금' })
  return (
    <li>
      <div className="flex items-center gap-1.5">
        <span className="min-w-0 flex-1 text-[12.5px] text-sub">
          <span className="block truncate">{item.label}</span>
          <span className="tnum block truncate font-semibold text-ink">
            {c.amount.toLocaleString('ko-KR')}원 · {c.category}
          </span>
        </span>
        <button
          onClick={() => setEdit(open ? null : item.id)}
          aria-expanded={open}
          aria-label={`${item.label} 수정`}
          className={`${BTN} text-brand`}
        >
          {open ? '닫기' : '수정'}
        </button>
        <button
          onClick={() => remove(c.id)}
          aria-label={`${item.label} 되돌리기`}
          className={`${BTN} text-sub`}
        >
          되돌리기
        </button>
      </div>
      {open && (
        <div className="mt-1.5 grid grid-cols-2 gap-2">
          <div className="rounded-btn bg-white px-1.5">
            <SelectCell
              label="카테고리"
              value={now}
              options={options}
              onChange={(v) => {
                const i = v.indexOf(':')
                update(c.id, {
                  kind: v.slice(0, i) as typeof c.kind,
                  category: v.slice(i + 1),
                })
              }}
            />
          </div>
          <div className="rounded-btn bg-white px-1.5">
            <NumberCell
              label="금액"
              value={c.amount}
              onCommit={(amount) => update(c.id, { amount })}
            />
          </div>
        </div>
      )}
    </li>
  )
}
