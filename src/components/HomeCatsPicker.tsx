import { useEffect, useMemo, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import Card from './Card'
import { budgetCats } from './BudgetBars'
import { useLedgerStore } from '../lib/store'
import { resolveLedger } from '../lib/carryover'
import { confessSums } from '../lib/confessLedger'
import { currentYm } from '../lib/format'
import { HOME_CATS_MAX, pickHomeCats } from '../lib/homeDashboard'

/**
 * 설정 › 홈에 보여줄 변동지출 (2026-12-21 홈 대시보드).
 * 카테고리 관리의 변동지출 목록에서 골라 홈 '이번 달 변동지출' 카드에 띄운다.
 * 고르기 전엔 이번 달 예산 큰 5개가 체크돼 보인다. 다 빼면 홈 카드가 숨는다.
 */
export default function HomeCatsPicker() {
  const { profile, categories, ledgers, confessions, updateProfile } = useLedgerStore()
  const variable = categories.variable
  const ym = currentYm()
  const shown = useMemo(() => {
    const l = resolveLedger(ledgers, ym)
    const { cats } = budgetCats(
      l.items,
      confessSums(confessions, ym),
      l.settledMembers ?? [],
      l.closed,
      'variable',
    )
    return pickHomeCats(variable, cats, profile.homeCats)
  }, [ledgers, confessions, ym, variable, profile.homeCats])

  // 홈 카드 아래 '홈에 보여줄 변동지출'로 들어오면 이 칸으로 내려온다
  const ref = useRef<HTMLDivElement>(null)
  const location = useLocation()
  const focus = (location.state as { focus?: string } | null)?.focus === 'home-cats'
  useEffect(() => {
    if (focus) ref.current?.scrollIntoView({ block: 'center' })
  }, [focus])

  const full = shown.length >= HOME_CATS_MAX
  const toggle = (c: string) =>
    updateProfile({
      homeCats: shown.includes(c) ? shown.filter((x) => x !== c) : [...shown, c],
    })

  return (
    <div ref={ref}>
      <Card>
        <h2 className="text-[15px] font-bold text-ink">홈에 보여줄 변동지출</h2>
        <p className="mb-3 mt-1 text-[12.5px] text-sub">
          {HOME_CATS_MAX}개까지 골라요 · {shown.length}개 골랐어요
        </p>
        <div className="flex flex-wrap gap-1.5">
          {variable.map((c) => {
            const on = shown.includes(c)
            return (
              <button
                key={c}
                onClick={() => toggle(c)}
                disabled={!on && full}
                aria-pressed={on}
                className={`rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors disabled:opacity-40 ${
                  on ? 'bg-brand text-white' : 'bg-bg text-ink'
                }`}
              >
                {c}
              </button>
            )
          })}
        </div>
      </Card>
    </div>
  )
}
