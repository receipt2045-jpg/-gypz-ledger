import { ChevronRight } from 'lucide-react'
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
      className="flex w-full items-center justify-between gap-3 rounded-card bg-brand px-5 py-4 text-left text-white shadow-card active:opacity-90"
    >
      <span>
        <span className="block text-[16px] font-extrabold">
          {goal
            ? `우리집 저축률 ${savingPct(goal.income, goal.saving)}%, 레포트 보기`
            : `${year}년 새해 목표 세우기`}
        </span>
        <span className="mt-1 block text-[13px] font-medium leading-relaxed">
          {goal ? '자랑할 이미지와 새해 목표를 볼 수 있어요' : '1년 돌아보고 우리집 저축률 레포트를 받아 보세요'}
        </span>
      </span>
      <ChevronRight size={20} className="shrink-0" />
    </button>
  )
}
