import { ChevronRight, NotebookPen } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { yearGoalOpen } from '../lib/yearGoal'
import { isDone, PLAN_YEAR, readRoom, REVIEW_YEAR } from '../lib/yearReview'

/** 홈 부부 연말회고 카드 — 새해 목표 카드와 같은 모양, 같은 기간(2027년 1월 31일까지) (2026-12-27 결영) */
export default function YearReviewCard() {
  const navigate = useNavigate()
  if (!yearGoalOpen()) return null
  const room = readRoom()
  const [title, sub] = !room
    ? ['부부 연말회고 하기', `올해를 같이 돌아보고 ${PLAN_YEAR}년 계획도 세워요`]
    : isDone(room)
      ? [`우리 부부 ${REVIEW_YEAR} 결산 보기`, `자랑할 이미지와 ${PLAN_YEAR}년 목표를 볼 수 있어요`]
      : ['부부 연말회고 이어서 하기', '적던 곳부터 이어서 할 수 있어요']
  return (
    <button
      onClick={() => navigate('/year-review', { state: { from: 'home' } })}
      className="flex w-full items-center justify-between gap-3 rounded-card bg-card px-4 py-3.5 text-left shadow-card active:bg-bg"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand">
        <NotebookPen size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-extrabold text-ink">{title}</span>
        <span className="mt-0.5 block text-[12.5px] leading-relaxed text-sub">{sub}</span>
      </span>
      <ChevronRight size={20} className="shrink-0 text-cap" />
    </button>
  )
}
