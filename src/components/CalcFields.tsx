import type { ReactNode } from 'react'

/** 공개 계산기 입력 칸 — 이름·설명 아래에 칸 하나 */
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <p>
        <span className="text-[14px] font-semibold text-ink">{label}</span>
        {hint && <span className="ml-1.5 text-[12px] text-cap">{hint}</span>}
      </p>
      <div className="mt-1.5">{children}</div>
    </div>
  )
}

/** 하나만 고르는 버튼 줄 */
export function Chips<T extends string>({
  label,
  hint,
  value,
  options,
  onChange,
  wrap = false,
}: {
  label: string
  hint?: string
  value: T
  options: [T, string][]
  onChange: (v: T) => void
  wrap?: boolean
}) {
  return (
    <div>
      <p className="text-[14px] font-semibold text-ink">{label}</p>
      {hint && <p className="mt-0.5 text-[12.5px] leading-relaxed text-cap">{hint}</p>}
      <div className={`mt-1.5 gap-1.5 ${wrap ? 'grid grid-cols-2' : 'flex'}`} role="group" aria-label={label}>
        {options.map(([k, text]) => (
          <button
            key={k}
            type="button"
            onClick={() => onChange(k)}
            aria-pressed={value === k}
            className={`min-h-[44px] flex-1 rounded-xl px-1 py-2.5 text-[14px] font-bold ${
              value === k ? 'bg-ink text-white' : 'bg-bg text-sub'
            }`}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  )
}

/** 이름과 금액 한 줄 */
export function Row({ label, children, strong = false }: { label: string; children: ReactNode; strong?: boolean }) {
  return (
    <p className={`flex justify-between gap-3 ${strong ? 'text-[16px] font-extrabold text-ink' : 'text-[14px]'}`}>
      <span className={strong ? '' : 'text-sub'}>{label}</span>
      <span className="tnum shrink-0 text-ink">{children}</span>
    </p>
  )
}
