import { useState } from 'react'
import AmountInput from './AmountInput'
import { genId } from '../lib/carryover'
import { abbreviateKRW } from '../lib/format'
import type { AssetItem } from '../types'

/** 대략 총액 세 칸 → 공동 자산 항목 (0원 칸은 안 만든다) */
export function quickAssetItems(cash: number, home: number, debt: number): AssetItem[] {
  const out: AssetItem[] = []
  if (cash > 0)
    out.push({
      id: genId(),
      kind: 'asset',
      group: 'cash',
      name: '통장·주식 (대략)',
      amount: cash,
      owner: '공동',
    })
  if (home > 0)
    out.push({
      id: genId(),
      kind: 'asset',
      group: 'realestate',
      name: '집·전세보증금 (대략)',
      amount: home,
      owner: '공동',
    })
  if (debt > 0)
    out.push({
      id: genId(),
      kind: 'debt',
      group: 'cash',
      name: '대출 (대략)',
      amount: debt,
      owner: '공동',
    })
  return out
}

/**
 * 처음 자산은 대략 총액부터 (2026-12-12, 처음 쓰는 사람 흐름: 가입자 중 첫 자산 23%).
 * 통장마다 나눠 적는 표가 처음엔 무거워서 — 세 칸만 받고 순자산을 바로 보여 준다.
 * 나눠 적고 싶으면 나중에 자산 탭에서 항목을 고치거나 '통장별로 적을게요'로 예전 화면.
 */
export default function QuickAssets({
  onSave,
  onDetail,
}: {
  onSave: (items: AssetItem[]) => void
  onDetail: () => void
}) {
  const [cash, setCash] = useState(0)
  const [home, setHome] = useState(0)
  const [debt, setDebt] = useState(0)
  const net = cash + home - debt
  const any = cash + home + debt > 0

  return (
    <div className="flex-1 space-y-4 px-5 pt-2">
      <h2 className="text-[22px] font-extrabold leading-snug text-ink">
        우리집 돈,
        <br />
        대략 얼마 있어요?
      </h2>
      <p className="text-[13.5px] text-sub">
        통장마다 나눠 적지 않아도 돼요. 두 사람 것을 합쳐서 대략만 적어 주세요.
      </p>

      <div className="space-y-4 rounded-card bg-card p-4 shadow-card">
        <Field label="통장·예적금·주식" hint="가진 돈을 다 합쳐서">
          <AmountInput
            man
            value={cash}
            onChange={setCash}
            ariaLabel="통장·예적금·주식 합계"
            autoFocus
          />
        </Field>
        <Field label="집·전세보증금" hint="대출 빼기 전 금액, 있으면">
          <AmountInput man value={home} onChange={setHome} ariaLabel="집·전세보증금" />
        </Field>
        <Field label="대출" hint="전세대출·주택담보대출·신용대출 합쳐서, 있으면">
          <AmountInput man value={debt} onChange={setDebt} ariaLabel="대출 합계" />
        </Field>
      </div>

      {any && (
        <div className="flex items-baseline justify-between rounded-card bg-brand/10 px-4 py-3">
          <span className="text-[14px] font-bold text-ink">우리집 순자산</span>
          <span
            className={`tnum text-[20px] font-extrabold ${net < 0 ? 'text-danger' : 'text-brand'}`}
          >
            {net < 0 ? '−' : ''}
            {abbreviateKRW(Math.abs(net))}
          </span>
        </div>
      )}

      <button
        disabled={!any}
        onClick={() => onSave(quickAssetItems(cash, home, debt))}
        className="h-[52px] w-full rounded-btn bg-brand text-[16px] font-bold text-white disabled:opacity-40"
      >
        이대로 저장
      </button>
      <button
        onClick={onDetail}
        className="block w-full py-2 text-center text-[12.5px] text-cap underline-offset-2 active:underline"
      >
        통장별로 나눠 적을게요
      </button>
    </div>
  )
}

function Field({
  label,
  hint,
  children,
}: {
  label: string
  hint: string
  children: React.ReactNode
}) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-baseline gap-1.5">
        <span className="text-[13.5px] font-bold text-ink">{label}</span>
        <span className="text-[12px] text-cap">{hint}</span>
      </span>
      {children}
    </label>
  )
}
