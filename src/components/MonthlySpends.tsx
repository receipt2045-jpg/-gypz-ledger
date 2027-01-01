import { useState } from 'react'
import { ChevronDown, Plus } from 'lucide-react'
import { useLedgerStore } from '../lib/store'
import { genId } from '../lib/carryover'
import { guessSpendCategory } from '../lib/confessParser'
import { addMonths, lastDueYm } from '../lib/childRecurring'
import {
  dropSpend,
  installmentNo,
  lastSpendYm,
  monthlyTotal,
  nextSpend,
  putSpend,
  spendInMonth,
} from '../lib/monthlySpends'
import { currentYm, formatWon, formatYmKorean } from '../lib/format'
import type { MonthlySpend } from '../types'
import AmountInput from './AmountInput'

const thisYm = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`

const field =
  'w-full rounded-btn border border-line bg-white px-3 py-2.5 text-[14px] text-ink outline-none focus:border-brand placeholder:text-cap'
const chip = (on: boolean) =>
  `min-w-0 flex-1 truncate rounded-btn py-2 text-[13px] font-bold transition-colors ${
    on ? 'bg-brand text-white' : 'bg-white text-sub active:bg-line'
  }`

/**
 * 매달 나가는 돈·할부 (2026-12-22 의견 6건) — 소비 기록 화면의 접는 카드.
 * 한 번 정해 두면 그날이 지나 앱을 열 때 소비 기록에 적힌다 (lib/monthlySpends).
 */
export default function MonthlySpends() {
  const { profile } = useLedgerStore()
  const rules = profile.monthlySpends ?? []
  const [open, setOpen] = useState(false)
  /** 'new' = 새로 적기, id = 그 줄 고치기 */
  const [editing, setEditing] = useState<string | null>(null)
  // 위 '쓴 돈' 카드·달력과 같은 한 달(시작일~)로 센다
  const ym = currentYm()
  const total = monthlyTotal(rules, ym)
  const live = rules.filter((r) => nextSpend(r))
  const done = rules.filter((r) => !nextSpend(r))

  // 종류별 합계 — "구독이 여러 개라 건별로 적어 합산하고 싶어요" (12-16)
  const sums = new Map<string, number>()
  for (const r of rules) {
    const v = spendInMonth(r, ym)
    if (v > 0) sums.set(r.category, (sums.get(r.category) ?? 0) + v)
  }

  return (
    <div className="rounded-card bg-card px-4 py-3.5 shadow-card">
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <span className="min-w-0">
          <span className="block text-[14px] font-bold text-ink">매달 나가는 돈 · 할부</span>
          <span className="tnum mt-0.5 block text-[12px] text-sub">
            {rules.length > 0
              ? `이번 달 ${formatWon(total)} · ${live.length}개`
              : '한 번 정해 두면 그날 저절로 적혀요'}
          </span>
        </span>
        <ChevronDown
          size={18}
          className={`shrink-0 text-cap transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div className="mt-3 space-y-2">
          {sums.size > 1 && (
            <p className="tnum text-[12px] leading-relaxed text-sub">
              {[...sums].map(([c, v]) => `${c} ${formatWon(v)}`).join(' · ')}
            </p>
          )}
          {[...live, ...done].map((r) =>
            editing === r.id ? (
              <SpendForm key={r.id} rule={r} onClose={() => setEditing(null)} />
            ) : (
              <SpendRow key={r.id} rule={r} onEdit={() => setEditing(r.id)} />
            ),
          )}
          {editing === 'new' ? (
            <SpendForm onClose={() => setEditing(null)} />
          ) : (
            <button
              onClick={() => setEditing('new')}
              className="flex w-full items-center justify-center gap-1 rounded-btn bg-brand/10 py-2.5 text-[13px] font-bold text-brand active:bg-brand/20"
            >
              <Plus size={15} /> 추가하기
            </button>
          )}
        </div>
      )}
    </div>
  )
}

function SpendRow({ rule, onEdit }: { rule: MonthlySpend; onEdit: () => void }) {
  const next = nextSpend(rule)
  const last = lastSpendYm(rule)
  return (
    <button
      onClick={onEdit}
      aria-label={`${rule.label} 고치기`}
      className="flex w-full items-center justify-between gap-3 rounded-btn bg-bg px-3 py-2.5 text-left active:bg-line"
    >
      <span className="min-w-0">
        <span className="block truncate text-[14px] font-bold text-ink">{rule.label}</span>
        <span className="block text-[12px] text-sub">
          {rule.category}
          {next
            ? ` · ${next.date.getMonth() + 1}월 ${next.date.getDate()}일${
                rule.count ? ` · ${installmentNo(rule, next.ym)}/${rule.count}회` : ''
              }`
            : ` · ${last ? formatYmKorean(last) : ''}에 끝났어요`}
        </span>
      </span>
      <span className={`tnum shrink-0 text-[14px] font-bold ${next ? 'text-ink' : 'text-cap'}`}>
        {formatWon(next?.amount ?? rule.amount)}
      </span>
    </button>
  )
}

function SpendForm({ rule, onClose }: { rule?: MonthlySpend; onClose: () => void }) {
  const { profile, categories, aliases, memberNo, changeMonthlySpends, runMonthlySpends } =
    useLedgerStore()
  const me: 1 | 2 = memberNo ?? 1
  const names: [string, string] = [profile.member1Name, profile.member2Name]
  const today = new Date()
  const ym = thisYm(today)

  const [split, setSplit] = useState(!!rule?.count)
  const [label, setLabel] = useState(rule?.label ?? '')
  const [amount, setAmount] = useState(rule?.amount ?? 0)
  const [count, setCount] = useState(rule?.count ?? 3)
  const [nth, setNth] = useState(1)
  const [day, setDay] = useState(rule?.day ?? today.getDate())
  const [from, setFrom] = useState<'this' | 'next'>('this')
  // 카테고리를 아직 안 골랐으면 이름을 보고 고르고, 모르는 이름은 '기타'로 — 첫 고정지출(보험)로 적히지 않게.
  // 운영에서 만든 집엔 '기타'가 없는 곳이 많다 — 그땐 할부는 생활용품, 매달 같은 돈은 구독
  const autoCat = (name: string, on: boolean) => {
    const g = guessSpendCategory(name, categories, aliases)
    if (g) return `${g.kind}:${g.category}`
    const { fixed: f, variable: v } = categories
    const pick = (list: string[], sub: string) =>
      ['기타', sub].find((c) => list.includes(c)) ?? list[0]
    return (on && v.length) || !f.length
      ? `variable:${pick(v, '생활용품')}`
      : `fixed:${pick(f, '구독')}`
  }
  const [cat, setCat] = useState(rule ? `${rule.kind}:${rule.category}` : autoCat('', false))
  const [catTouched, setCatTouched] = useState(!!rule)
  const pickSplit = (on: boolean) => {
    setSplit(on)
    if (!catTouched) setCat(autoCat(label, on))
  }
  const typeLabel = (name: string) => {
    setLabel(name)
    if (!catTouched) setCat(autoCat(name, split))
  }
  const [who, setWho] = useState<1 | 2 | 'shared'>(
    rule ? (rule.shared ? 'shared' : rule.memberNo) : me,
  )
  const [pay, setPay] = useState<1 | 2 | 'cash'>(rule?.cash ? 'cash' : (rule?.cardOwner ?? me))
  const [asking, setAsking] = useState(false)

  const firstYm = from === 'this' ? ym : addMonths(ym, 1)
  const [kind, ...rest] = cat.split(':')
  const ready = label.trim() !== '' && amount > 0
  const draft: MonthlySpend = {
    id: rule?.id ?? '',
    label: label.trim(),
    kind: kind as MonthlySpend['kind'],
    category: rest.join(':'),
    amount,
    day,
    // 이미 내고 있는 할부는 첫 달을 거슬러 잡고, 지난달까지는 적은 걸로 친다 — 지난 기록이 갑자기 생기지 않게
    startYm: rule?.startYm ?? (split ? addMonths(firstYm, 1 - Math.min(nth, count)) : firstYm),
    doneYm: rule ? rule.doneYm : addMonths(firstYm, -1),
    memberNo: who === 'shared' ? (rule?.memberNo ?? me) : who,
    ...(split ? { count } : {}),
    ...(who === 'shared' ? { shared: true } : {}),
    ...(pay === 'cash' ? { cash: true } : { cardOwner: pay }),
  }
  const writesNow = !rule && from === 'this' && ready && lastDueYm(day, today) >= ym

  const save = () => {
    if (!ready) return
    changeMonthlySpends(putSpend({ ...draft, id: rule?.id ?? genId() }))
    runMonthlySpends()
    onClose()
  }

  const groups = [
    ['fixed', '고정지출'],
    ['variable', '변동지출'],
  ] as const
  // 지운 카테고리로 정해 둔 줄도 고칠 수 있게
  const missing =
    rule && !categories[rule.kind].includes(rule.category) ? `${rule.kind}:${rule.category}` : null

  return (
    <div className="space-y-2.5 rounded-btn bg-bg p-3">
      {!rule && (
        <div className="flex gap-1.5">
          <button onClick={() => pickSplit(false)} aria-pressed={!split} className={chip(!split)}>
            매달 같은 돈
          </button>
          <button onClick={() => pickSplit(true)} aria-pressed={split} className={chip(split)}>
            카드 할부
          </button>
        </div>
      )}
      <input
        value={label}
        onChange={(e) => typeLabel(e.target.value)}
        aria-label="이름"
        placeholder={split ? '이름 (예: 냉장고)' : '이름 (예: 넷플릭스)'}
        className={field}
      />
      <AmountInput
        value={amount}
        onChange={setAmount}
        ariaLabel={split ? '할부 전체 금액' : '한 달 금액'}
        placeholder={split ? '전체 금액' : '한 달 금액'}
      />
      {split && (
        <div className="flex gap-2">
          <label className="min-w-0 flex-1 text-[12px] font-bold text-sub">
            몇 개월
            <select
              value={count}
              onChange={(e) => {
                const n = Number(e.target.value)
                setCount(n)
                setNth((k) => Math.min(k, n))
              }}
              className={`${field} mt-1`}
            >
              {Array.from({ length: 59 }, (_, i) => i + 2).map((n) => (
                <option key={n} value={n}>
                  {n}개월
                </option>
              ))}
            </select>
          </label>
          {!rule && (
            <label className="min-w-0 flex-1 text-[12px] font-bold text-sub">
              {from === 'this' ? '이번 달' : '다음 달'}이 몇 번째
              <select
                value={nth}
                onChange={(e) => setNth(Number(e.target.value))}
                className={`${field} mt-1`}
              >
                {Array.from({ length: count }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n}번째
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}
      <div className="flex gap-2">
        <label className="min-w-0 flex-1 text-[12px] font-bold text-sub">
          나가는 날
          <select
            value={day}
            onChange={(e) => setDay(Number(e.target.value))}
            className={`${field} mt-1`}
          >
            {Array.from({ length: 31 }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n === 31 ? '말일' : `${n}일`}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-0 flex-1 text-[12px] font-bold text-sub">
          카테고리
          <select
            value={cat}
            onChange={(e) => {
              setCat(e.target.value)
              setCatTouched(true)
            }}
            className={`${field} mt-1`}
          >
            {missing && <option value={missing}>{rule?.category}</option>}
            {groups.map(([g, name]) => (
              <optgroup key={g} label={name}>
                {categories[g].map((c) => (
                  <option key={c} value={`${g}:${c}`}>
                    {c}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
      </div>
      <div className="flex gap-1.5" role="group" aria-label="누가 쓰는 돈">
        {([1, 2, 'shared'] as const).map((m) => (
          <button
            key={m}
            onClick={() => setWho(m)}
            aria-pressed={who === m}
            className={chip(who === m)}
          >
            {m === 'shared' ? '공동' : names[m - 1]}
          </button>
        ))}
      </div>
      <div className="flex gap-1.5" role="group" aria-label="어떻게 내는지">
        {([1, 2, 'cash'] as const).map((m) => (
          <button
            key={m}
            onClick={() => setPay(m)}
            aria-pressed={pay === m}
            className={chip(pay === m)}
          >
            {m === 'cash' ? '현금·이체' : `${names[m - 1]} 카드`}
          </button>
        ))}
      </div>
      {!rule && (
        <div className="flex gap-1.5" role="group" aria-label="언제부터">
          {(['this', 'next'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFrom(f)}
              aria-pressed={from === f}
              className={chip(from === f)}
            >
              {f === 'this' ? '이번 달부터' : '다음 달부터'}
            </button>
          ))}
        </div>
      )}
      {split && ready && (
        <p className="tnum text-[12px] text-sub">
          한 달 {formatWon(Math.floor(amount / count))} · {formatYmKorean(lastSpendYm(draft) ?? ym)}
          에 끝나요
        </p>
      )}
      {writesNow && (
        <p className="text-[12px] leading-relaxed text-sub">
          이번 달 것은 저장하면 바로 적혀요. 이미 적었으면 '다음 달부터'를 골라 주세요
        </p>
      )}
      {rule && (
        <p className="text-[12px] text-sub">이미 적힌 기록은 그대로 두고, 다음 것부터 바뀌어요</p>
      )}
      <div className="flex gap-1.5">
        {rule && (
          <button
            onClick={() => {
              if (!asking) return setAsking(true)
              changeMonthlySpends(dropSpend(rule.id))
              onClose()
            }}
            className="rounded-btn bg-white px-3 py-2.5 text-[13px] font-bold text-danger active:bg-line"
          >
            {asking ? '정말 지울까요?' : '지우기'}
          </button>
        )}
        <button
          onClick={onClose}
          className="flex-1 rounded-btn bg-white py-2.5 text-[13px] font-bold text-sub active:bg-line"
        >
          닫기
        </button>
        <button
          onClick={save}
          disabled={!ready}
          className="flex-1 rounded-btn bg-brand py-2.5 text-[13px] font-bold text-white active:bg-brand-dark disabled:opacity-40"
        >
          저장
        </button>
      </div>
    </div>
  )
}
