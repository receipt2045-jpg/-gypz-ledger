import { useEffect, useState } from 'react'
import AmountInput from './AmountInput'
import { emptyItem } from '../lib/carryover'
import { abbreviateKRW, formatMonthKorean } from '../lib/format'
import { splitContributions, totalLeft } from '../lib/budgetPlan'
import { clearDraft, readDraft, saveDraft } from '../lib/formDraft'
import type { BudgetItem, Contributions } from '../types'

export const QUICK_LIVING = '생활비'

/** 두 가지 답으로 첫 예산 항목을 만든다 — 월급은 각자 주수입, 생활비는 공동통장에서 */
export function quickBudgetItems(
  pay1: number,
  pay2: number,
  living: number,
): {
  items: BudgetItem[]
  con: Contributions
} {
  const items: BudgetItem[] = []
  if (pay1 > 0) items.push({ ...emptyItem('income', '주수입', 1), planned: pay1 })
  if (pay2 > 0) items.push({ ...emptyItem('income', '주수입', 2), planned: pay2 })
  if (living > 0)
    items.push({
      ...emptyItem('variable', QUICK_LIVING, pay1 >= pay2 ? 1 : 2),
      planned: living,
      shared: true,
    })
  return { items, con: splitContributions(items, 'income') }
}

/** 적다 만 답 (lib/formDraft) — 나갔다 오거나 새로고침해도 이어서 */
interface SavedDraft {
  ym: string
  step: 1 | 2 | 3
  pay: [number, number]
  living: number
}
const DRAFT = 'budget.quick'
const savedDraftOk = (v: Record<string, unknown>) =>
  typeof v.ym === 'string' &&
  [1, 2, 3].includes(v.step as number) &&
  Array.isArray(v.pay) &&
  v.pay.length === 2 &&
  [...v.pay, v.living].every((n) => typeof n === 'number' && n >= 0)

/**
 * 처음 예산은 두 가지만 묻는다 (2026-12-12, 처음 쓰는 사람 흐름: 가입자 중 첫 예산 18%).
 * 남편·공동·아내 15칸 표가 처음엔 너무 많아서 — 월급, 생활비만 받고 남는 돈을 보여 준다.
 * 표는 저장한 뒤 '표에서 더 나누기'나 처음부터 '표로 직접 쓸게요'로.
 */
export default function QuickBudget({
  ym,
  names,
  me,
  onSave,
  onTable,
}: {
  ym: string
  names: [string, string]
  me: 1 | 2
  onSave: (items: BudgetItem[], con: Contributions) => void
  onTable: () => void
}) {
  const [kept] = useState(() => {
    const d = readDraft<SavedDraft>(DRAFT, savedDraftOk)
    return d?.ym === ym ? d : null
  })
  const [step, setStep] = useState<1 | 2 | 3>(kept?.step ?? 1)
  const [pay, setPay] = useState<[number, number]>(kept?.pay ?? [0, 0])
  const [living, setLiving] = useState(kept?.living ?? 0)
  useEffect(() => {
    if (pay[0] + pay[1] + living === 0) return clearDraft(DRAFT)
    const now: SavedDraft = { ym, step, pay, living }
    saveDraft(DRAFT, now)
  }, [ym, step, pay, living])
  const plan = quickBudgetItems(pay[0], pay[1], living)
  const left = totalLeft(plan.items, plan.con)
  const month = formatMonthKorean(ym)

  return (
    <div className="space-y-4 px-5 pt-2">
      <p className="text-[12.5px] font-bold text-brand">{step < 3 ? `${step} / 2` : '다 됐어요'}</p>

      {step === 1 && (
        <>
          <h2 className="text-[22px] font-extrabold leading-snug text-ink">
            {month}에 들어오는 돈은
            <br />
            얼마예요?
          </h2>
          <p className="text-[13.5px] text-sub">월급 같은 매달 들어오는 돈이요. 대략이어도 돼요.</p>
          <div className="space-y-3 rounded-card bg-card p-4 shadow-card">
            {([1, 2] as const).map((m) => (
              <label key={m} className="block">
                <span className="mb-1.5 block text-[13.5px] font-bold text-ink">
                  {names[m - 1]}
                  {m === me && <span className="ml-1 text-[12px] font-medium text-cap">(나)</span>}
                </span>
                <AmountInput
                  man
                  value={pay[m - 1]}
                  onChange={(v) => setPay((p) => (m === 1 ? [v, p[1]] : [p[0], v]))}
                  ariaLabel={`${names[m - 1]} 한 달 수입`}
                  autoFocus={m === me}
                />
              </label>
            ))}
            <p className="text-[12px] text-cap">
              한 사람만 벌면 다른 칸은 비워 두세요
              {pay[0] + pay[1] === 0 && ' · 한 칸은 넣어야 다음으로 가요'}
            </p>
          </div>
          <button
            disabled={pay[0] + pay[1] === 0}
            onClick={() => setStep(2)}
            className="h-[52px] w-full rounded-btn bg-brand text-[16px] font-bold text-white disabled:opacity-40"
          >
            다음
          </button>
        </>
      )}

      {step === 2 && (
        <>
          <h2 className="text-[22px] font-extrabold leading-snug text-ink">
            한 달 생활비는
            <br />
            얼마 정도 써요?
          </h2>
          <p className="text-[13.5px] text-sub">
            식비·장보기·카페·생활용품처럼 매달 쓰는 돈이요. 대략이어도 돼요.
          </p>
          <div className="rounded-card bg-card p-4 shadow-card">
            <AmountInput
              man
              value={living}
              onChange={setLiving}
              ariaLabel="한 달 생활비"
              autoFocus
            />
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setStep(1)}
              className="h-[52px] flex-1 rounded-btn bg-card text-[15px] font-bold text-sub shadow-card"
            >
              이전
            </button>
            <button
              onClick={() => setStep(3)}
              className="h-[52px] flex-[2] rounded-btn bg-brand text-[16px] font-bold text-white"
            >
              다음
            </button>
          </div>
        </>
      )}

      {step === 3 && (
        <>
          <h2 className="text-[22px] font-extrabold leading-snug text-ink">
            {left >= 0 ? (
              <>
                한 달에
                <br />
                <span className="tnum text-brand">{abbreviateKRW(left)}</span> 남아요
              </>
            ) : (
              <>
                한 달에
                <br />
                <span className="tnum text-danger">{abbreviateKRW(-left)}</span> 모자라요
              </>
            )}
          </h2>
          <div className="space-y-2 rounded-card bg-card p-4 text-[14px] shadow-card">
            <Line label="들어오는 돈" value={pay[0] + pay[1]} />
            <Line label="생활비" value={-living} />
            <div className="border-t border-line pt-2">
              <Line label="남는 돈" value={left} strong />
            </div>
          </div>
          {living === 0 && (
            <p className="text-[13px] font-bold text-amber-700">
              생활비를 비워 둬서 아직 빼지 않은 금액이에요
            </p>
          )}
          <p className="text-[13px] leading-relaxed text-sub">
            {left > 0
              ? '남는 돈은 다음에 저축·고정비(보험·통신·주거)로 나누면 돼요. 지금은 이대로 저장해도 괜찮아요.'
              : '고정비·저축은 나중에 표에서 더 나누면 돼요.'}
          </p>
          <button
            onClick={() => {
              clearDraft(DRAFT)
              onSave(plan.items, plan.con)
            }}
            className="h-[52px] w-full rounded-btn bg-brand text-[16px] font-bold text-white"
          >
            이대로 예산 저장
          </button>
          <button
            onClick={() => setStep(2)}
            className="block w-full py-1 text-center text-[13px] font-bold text-sub"
          >
            이전
          </button>
        </>
      )}

      {step < 3 && (
        <button
          onClick={onTable}
          className="block w-full py-2 text-center text-[12.5px] text-cap underline-offset-2 active:underline"
        >
          표로 직접 나눠 쓸게요
        </button>
      )}
    </div>
  )
}

function Line({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between">
      <span className={strong ? 'font-bold text-ink' : 'text-sub'}>{label}</span>
      <span className={`tnum ${strong ? 'font-extrabold text-ink' : 'font-bold text-ink'}`}>
        {value < 0 ? '− ' : ''}
        {abbreviateKRW(Math.abs(value))}
      </span>
    </div>
  )
}
