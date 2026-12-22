import { useState } from 'react'
import { Calculator } from 'lucide-react'
import CalcPad from './CalcPad'
import { evaluate, isExpr } from '../lib/calc'
import { abbreviateKRW, formatComma, parseNumber } from '../lib/format'
import { useNumberText } from '../lib/useNumberText'

/** 한 칸에 넣을 수 있는 가장 큰 금액 — 1조원 */
const MAX_WON = 1_000_000_000_000

interface AmountInputProps {
  value: number
  onChange: (n: number) => void
  placeholder?: string
  autoFocus?: boolean
  className?: string
  suffix?: string
  error?: boolean // 검증 실패 시 강조 (브리프 P1 2.2)
  /**
   * 만원 단위로 받기 (2026-10-20 "40000000 입력하기 힘들어요") — 4000을 치면 4,000만원.
   * value·onChange는 그대로 원 단위. 1억 이상이면 칸 아래에 "2억 5,310만원"처럼 한글로도 보여 준다.
   */
  man?: boolean
  /** 1.5돈처럼 소수를 받는 칸 (2026-11-19 점검: 점이 지워져 1.5가 15가 됐다) — 콤마·계산식은 안 쓴다 */
  decimal?: boolean
  /**
   * 이보다 작으면 만원으로 적은 건지 되묻는다 (2026-12-22 초보자 검수: 예산은 만원, 연말정산은 원 단위라
   * 연봉 칸에 5000을 넣어도 그럴듯한 틀린 답이 나왔다)
   */
  askBelow?: number
  /** 화면 읽기 이름 — 칸 위 글씨가 label로 묶이지 않을 때 */
  ariaLabel?: string
}

/**
 * 천 단위 콤마 자동 포맷 금액 입력 (음수·비숫자 차단).
 * 계산기(2026-10-07): 옆 버튼으로 계산기 창을 열거나, "38000+12500"처럼 식을 치면
 * 칸을 떠날 때(또는 Enter) 계산한 값이 들어간다.
 */
export default function AmountInput({
  value,
  onChange,
  placeholder = '0',
  autoFocus,
  className = '',
  suffix,
  error = false,
  man = false,
  decimal = false,
  ariaLabel,
  askBelow,
}: AmountInputProps) {
  const dec = useNumberText(value, onChange, { blankZero: true })
  const scale = man ? 10_000 : 1
  const unit = suffix ?? (man ? '만원' : '원')
  const shown = Math.round(value / scale)
  const [draft, setDraft] = useState<string | null>(null)
  const [calcOpen, setCalcOpen] = useState(false)
  const display = decimal ? dec.text : (draft ?? (shown === 0 ? '' : formatComma(shown)))
  const preview = draft !== null ? evaluate(draft) : null

  // 1조원이 넘으면 받지 않고 알린다 — 9를 스무 번 치면 값이 바뀌고 '10,000,000,000,000,000억'이 됐다 (2026-12-22)
  const [tooBig, setTooBig] = useState(false)
  const put = (won: number) => {
    setTooBig(won > MAX_WON)
    if (won <= MAX_WON) onChange(won)
  }

  const commit = () => {
    if (draft === null) return
    const v = evaluate(draft)
    if (v !== null) put(Math.max(0, v) * scale)
    setDraft(null)
  }

  return (
    <div className={`relative ${className}`}>
      <div
        className={`flex items-center gap-1 rounded-btn border bg-white pl-3.5 pr-2.5 focus-within:border-brand ${
          error ? 'border-danger' : 'border-line'
        }`}
      >
        <input
          type="text"
          inputMode={decimal ? 'decimal' : 'numeric'}
          autoFocus={autoFocus}
          aria-label={ariaLabel}
          value={display}
          placeholder={placeholder}
          onChange={(e) => {
            const raw = e.target.value
            if (decimal) return dec.change(raw)
            if (isExpr(raw)) return setDraft(raw)
            setDraft(null)
            put(Math.max(0, parseNumber(raw)) * scale)
          }}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && draft !== null) {
              e.preventDefault()
              commit()
            }
          }}
          className="tnum min-w-0 w-full bg-transparent py-3 text-right text-[17px] font-semibold text-ink outline-none placeholder:font-normal placeholder:text-cap"
        />
        <span className="shrink-0 text-[15px] font-medium text-sub">{unit}</span>
        <button
          type="button"
          onClick={() => setCalcOpen(true)}
          aria-label="계산기"
          className="-mr-0.5 shrink-0 rounded-md p-1 text-cap active:bg-bg active:text-brand"
        >
          <Calculator size={16} />
        </button>
      </div>
      {draft !== null && (
        <p className="tnum absolute right-1 top-full z-10 mt-0.5 rounded bg-white/95 px-1 text-[12px] font-bold text-brand">
          {preview !== null
            ? `= ${formatComma(Math.max(0, preview))}${unit}`
            : '계산식을 마저 써 주세요'}
        </p>
      )}
      {askBelow && !man && draft === null && value > 0 && value < askBelow && (
        <p className="mt-1 text-right text-[12px] font-bold text-amber-700">
          {formatComma(value)}원이 맞나요?{' '}
          <button type="button" onClick={() => put(value * 10_000)} className="underline">
            {abbreviateKRW(value * 10_000)}으로 바꾸기
          </button>
        </p>
      )}
      {tooBig && (
        <p role="alert" className="mt-1 pr-1 text-right text-[12px] font-bold text-danger">
          1조원까지 넣을 수 있어요
        </p>
      )}
      {man && draft === null && value >= 100_000_000 && (
        <p className="tnum mt-1 pr-1 text-right text-[12px] font-medium text-sub">
          {abbreviateKRW(value)}
        </p>
      )}
      {calcOpen && (
        <CalcPad
          initial={shown}
          suffix={unit}
          onClose={() => setCalcOpen(false)}
          onDone={(n) => {
            put(n * scale)
            setCalcOpen(false)
          }}
        />
      )}
    </div>
  )
}
