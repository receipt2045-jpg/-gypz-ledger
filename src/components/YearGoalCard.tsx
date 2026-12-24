import { ChevronRight, Target } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useLedgerStore } from '../lib/store'
import { goalMonth, savingPct, yearGoalOpen } from '../lib/yearGoal'

/** 홈 새해 목표 카드 — 2027년 1월 31일까지만 (2026-12-24 결영: "이번만 잠시 열어줘") */
export default function YearGoalCard() {
  const navigate = useNavigate()
  const goals = useLedgerStore((s) => s.profile.yearGoals)
  if (!yearGoalOpen()) return null
  const year = goalMonth().slice(0, 4)
  const goal = goals?.[year]
  return (
    <button
      onClick={() => navigate('/year-goal')}
      className="flex w-full items-center justify-between gap-3 rounded-card bg-card px-4 py-3.5 text-left shadow-card active:bg-bg"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand">
        <Target size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-extrabold text-ink">
          {goal
            ? `우리집 저축률 ${savingPct(goal.income, goal.saving)}%, 레포트 보기`
            : `${year}년 새해 목표 세우기`}
        </span>
        <span className="mt-0.5 block text-[12.5px] leading-relaxed text-sub">
          {goal ? '자랑할 이미지와 새해 목표를 볼 수 있어요' : '1년 돌아보고 저축률 레포트 받아 보세요'}
        </span>
      </span>
      <ChevronRight size={20} className="shrink-0 text-cap" />
    </button>
  )
}
