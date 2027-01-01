import { isValidElement, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useNumberText } from '../lib/useNumberText'
import ShareMore from './ShareMore'
import { oneteamHidden } from '../lib/groble'

/** 원팀프로젝트 — 상담 창구가 열리기 전까지 계산기 아래 '결영이네와 같이'가 여기로 간다 */
export const ONETEAM_URL = 'https://moabuli.com/oneteam/'

/**
 * 돈 공부 계산기 공통 틀 (2026-10-07) — 뒤로(돈 공부), 제목, 한 줄 설명, 맨 아래 '결영이네와 같이'.
 * PC에서는 앱 틀(AppFrame) 안에서 가운데 720px.
 */
export default function CalcShell({
  title,
  lead,
  cta,
  wide,
  children,
}: {
  title: string
  lead: string
  /** 맨 아래 검은 버튼 문구 — 없으면 버튼을 안 둔다 */
  cta?: string
  /** PC에서 넓게(두 칸) — 내집마련 대출 찾기 */
  wide?: boolean
  children: ReactNode
}) {
  const navigate = useNavigate()
  return (
    <div
      className={`animate-fade-up space-y-3 lg:mx-auto ${wide ? 'lg:max-w-[1080px]' : 'lg:max-w-[720px]'}`}
    >
      <button
        onClick={() => navigate('/info')}
        className="-ml-1 flex items-center gap-0.5 pt-2 text-[14px] font-semibold text-sub"
      >
        <ChevronLeft size={19} />돈 공부
      </button>
      <header className="px-1">
        <h1 className="text-[20px] font-bold text-ink">{title}</h1>
        <p className="mt-1 text-[13.5px] leading-relaxed text-sub">{lead}</p>
      </header>
      {children}
      {cta && !oneteamHidden() && (
        <a
          href={ONETEAM_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between rounded-card bg-ink px-4 py-3.5 text-[14px] font-bold text-white"
        >
          {cta}
          <ChevronRight size={17} />
        </a>
      )}
      <p className="px-1 text-center text-[11.5px] leading-relaxed text-cap">
        참고용 계산이에요. 실제 금액은 금융회사·세무서 확인이 필요해요.
      </p>
      {/* 다른 자료로 (2026-10-24) — 자료 나눔 링크로 들어온 사람도 이어서 보게 */}
      <div className="pt-6">
        <ShareMore />
      </div>
    </div>
  )
}

/**
 * 계산기 입력 한 줄 — 이름 왼쪽, 칸 오른쪽. auto면 '가계부에서' 표시.
 * 금액이 다 보일 자리가 모자라면 칸이 다음 줄로 내려간다 (2027-01-02: 폭 320에서 150이 '1'로 보였다)
 */
export function CalcRow({
  label,
  auto,
  children,
}: {
  label: string
  auto?: string
  children: ReactNode
}) {
  // 나이·% 칸은 140이면 되고, 금액 칸은 500,000,000원이 다 보일 만큼
  const room = isValidElement(children) && children.type === NumField ? 'min-w-[140px]' : 'min-w-[184px]'
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b border-bg py-2.5 last:border-b-0">
      <span className="max-w-full shrink-0 text-[13.5px] text-sub">
        {label}
        {auto && (
          <span className="ml-1.5 rounded bg-brand/10 px-1.5 py-px text-[10.5px] font-bold text-brand">
            {auto}
          </span>
        )}
      </span>
      <span className={`${room} flex-1`}>{children}</span>
    </div>
  )
}

/** 숫자 칸(나이·% 등) — 단위는 칸 안 오른쪽 */
export function NumField({
  value,
  onChange,
  unit,
  decimal,
  label,
}: {
  value: number
  onChange: (n: number) => void
  unit: string
  decimal?: boolean
  label: string
}) {
  const { text, change } = useNumberText(value, onChange, { decimal: !!decimal })
  return (
    <span className="ml-auto flex w-[140px] items-center gap-1 rounded-btn border border-line bg-white px-3 focus-within:border-brand">
      <input
        aria-label={label}
        inputMode={decimal ? 'decimal' : 'numeric'}
        value={text}
        onChange={(e) => change(e.target.value)}
        className="tnum min-w-0 w-full bg-transparent py-2 text-right text-[15px] font-semibold text-ink outline-none"
      />
      <span className="shrink-0 text-[13px] text-sub">{unit}</span>
    </span>
  )
}
