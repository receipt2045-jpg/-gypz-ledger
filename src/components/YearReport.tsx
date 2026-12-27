import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Share2 } from 'lucide-react'
import Card from './Card'
import ProgressBar from './ProgressBar'
import { drawYearReport, shareYearReport } from '../lib/yearReportImage'
import { cutTotal, goalPct, reportTitle, savingPct } from '../lib/yearGoal'
import { abbreviateKRW, formatYmKorean } from '../lib/format'
import type { YearGoal } from '../types'

/**
 * 우리집 저축 레포트 — 보이는 그림 그대로 공유된다. 금액은 처음부터 가려 둔다.
 * PC(가로 1024px 이상): 왼쪽에 공유할 그림과 버튼, 오른쪽에 목표·지출. 폰에서는 한 줄 (2026-12-27).
 * children은 맨 끝에 붙는 버튼.
 */
export default function YearReport({ goal, children }: { goal: YearGoal; children?: ReactNode }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [hide, setHide] = useState(true)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<'shared' | 'saved' | 'failed' | null>(null)
  const pct = savingPct(goal.income, goal.saving)
  const next = goalPct(goal)

  useEffect(() => {
    let on = true
    const draw = () => on && ref.current && drawYearReport(ref.current, goal, hide)
    draw()
    void document.fonts?.ready.then(draw)
    return () => {
      on = false
    }
  }, [goal, hide])

  const share = async () => {
    if (busy) return
    setBusy(true)
    setDone(await shareYearReport(goal, hide).catch(() => 'failed' as const))
    setBusy(false)
  }

  return (
    <div className="space-y-4 lg:grid lg:grid-cols-[420px_minmax(0,1fr)] lg:items-start lg:gap-6 lg:space-y-0">
      <div className="lg:sticky lg:top-8">
        <canvas
          ref={ref}
          role="img"
          aria-label={`${goal.year - 1} 우리집 저축 레포트. ${reportTitle(pct)}, 저축률 ${pct}%, ${goal.year}년 목표 저축률 ${next}%`}
          className="mx-auto block w-full max-w-[420px] rounded-card shadow-card"
        />
        <label className="mt-3 flex items-center justify-center gap-2 text-[14px] font-semibold text-sub">
          <input
            type="checkbox"
            checked={hide}
            onChange={(e) => setHide(e.target.checked)}
            className="h-[18px] w-[18px] accent-brand"
          />
          금액 가리고 비율만 보여주기
        </label>
        <button
          onClick={share}
          disabled={busy}
          className="mx-auto mt-3 flex h-[52px] w-full max-w-[420px] items-center justify-center gap-1.5 rounded-btn bg-ink text-[15px] font-bold text-white active:opacity-90 disabled:opacity-60"
        >
          <Share2 size={18} />
          {busy ? '만드는 중…' : '레포트 자랑하기'}
        </button>
        <p aria-live="polite" className="mt-1.5 text-center text-[12.5px] text-sub">
          {done === 'saved' && '이미지로 저장했어요'}
          {done === 'failed' && '이미지를 만들지 못했어요. 잠시 후 다시 해 주세요'}
        </p>
      </div>

      <div className="min-w-0 space-y-4">
        <Card>
          <p className="text-[15px] font-bold text-ink">
            {goal.year}년에는 {next}%까지
          </p>
          <p className="mt-1 text-[13.5px] text-sub">
            한 달 저축 {abbreviateKRW(goal.saving)} → {abbreviateKRW(goal.saving + cutTotal(goal.cuts))}
          </p>
          <div className="mt-3 space-y-2.5">
            {goal.cuts.map((c) => (
              <div key={c.category} className="flex justify-between text-[14px]">
                <span className="font-semibold text-sub">{c.category}</span>
                <span className="tnum font-bold text-ink">
                  {abbreviateKRW(c.from)} → <span className="text-brand">{abbreviateKRW(c.to)}</span>
                </span>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <p className="text-[15px] font-bold text-ink">한 달 평균 어디에 썼을까요</p>
          <CatBars cats={goal.cats} />
          <p className="mt-3 text-[12.5px] text-cap">
            {formatYmKorean(goal.months[0].ym)} ~ {formatYmKorean(goal.months[goal.months.length - 1].ym)},{' '}
            {goal.months.length}개월 기준
          </p>
        </Card>
        {children}
      </div>
    </div>
  )
}

export function CatBars({ cats, max = 6 }: { cats: YearGoal['cats']; max?: number }) {
  return (
    <div className="mt-3 space-y-3">
      {cats.slice(0, max).map((c) => (
        <div key={`${c.kind}:${c.category}`}>
          <div className="mb-1 flex justify-between text-[13.5px]">
            <span className="font-semibold text-sub">{c.category}</span>
            <span className="tnum font-bold text-ink">{abbreviateKRW(c.average)}</span>
          </div>
          <ProgressBar ratio={c.average / cats[0].average} />
        </div>
      ))}
    </div>
  )
}
