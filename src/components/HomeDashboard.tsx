import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import Card from './Card'
import InfoTip from './InfoTip'
import { groupRows, ownerRows } from '../lib/assetGlance'
import { OWNER_COLOR } from './AssetGlance'
import { TERM_TIP } from '../lib/constants'
import { abbreviateKRW, signedAbbrev, wonOrShort as won } from '../lib/format'
import { STATUS_LABEL, type GaugeStatus, type HomeCatRow } from '../lib/homeDashboard'
import type { AssetItem } from '../types'

/**
 * 홈 대시보드 카드 세 장 (2026-12-21 2안):
 * ① 순자산(자산 종류별 비율 + 누구 이름으로) ② 수입·지출·저축·투자 ③ 이번 달 변동지출 항목별 게이지.
 * 문구는 지금 홈·가계부·자산 화면에 있는 말 그대로 쓴다.
 */

/** ① 순자산 카드 — 누르면 우리집 자산 */
export function NetWorthCard({
  title,
  netWorth,
  prevNetWorth,
  first = false,
  compareLabel = '지난달보다',
  items,
  owners,
  onOpen,
}: {
  /** 예: '12월 순자산' */
  title: string
  netWorth: number
  prevNetWorth: number
  /** 견줄 지난 기록이 없음 — 처음 넣은 자산이 '지난달보다 +2억'으로 보이지 않게 (2026-12-22) */
  first?: boolean
  /** '지난달보다' / 연간 리포트면 '연초보다' */
  compareLabel?: string
  items: AssetItem[]
  /** 자산 주인 — 남편·아내·공동·아이 (자산 화면과 같은 순서) */
  owners: string[]
  onOpen: () => void
}) {
  const delta = signedAbbrev(netWorth - prevNetWorth)
  const rows = groupRows(items)
  const debts = items.filter((it) => it.kind === 'debt').reduce((a, it) => a + it.amount, 0)
  const owned = ownerRows(items, owners)
  const ownerColor = (name: string) => OWNER_COLOR[owners.indexOf(name)] ?? OWNER_COLOR[2]
  return (
    <Card className="!p-0">
      <button onClick={onOpen} className="block w-full px-4 pb-3 pt-4 text-left active:bg-bg">
        <div className="flex items-center justify-between">
          <p className="text-[13px] text-cap">
            {title}
            <InfoTip text={TERM_TIP.netWorth} />
          </p>
          <ChevronRight size={18} className="text-cap" />
        </div>
        <p className="tnum mt-0.5 text-[30px] font-extrabold leading-tight tracking-tight text-ink">
          {abbreviateKRW(netWorth)}
        </p>
        <p
          className={`text-[14px] font-semibold ${delta.zero || first || items.length === 0 ? 'text-cap' : delta.positive ? 'text-brand' : 'text-danger'}`}
        >
          {items.length === 0
            ? '아직 자산을 안 넣었어요'
            : first
              ? '첫 자산 기록이에요'
              : `${compareLabel} ${delta.zero ? '변동 없음' : delta.text}`}
        </p>
        {debts > 0 && (
          <p className="tnum mt-1 text-[12.5px] text-sub">
            부채 {abbreviateKRW(debts)} · 빼면 순자산 {abbreviateKRW(netWorth)}
          </p>
        )}
        {rows.length > 0 && (
          <div className="mt-3">
            <div
              className="flex h-2 overflow-hidden rounded-full bg-line"
              role="img"
              aria-label={`자산 종류별 비율: ${rows.map((r) => `${r.label} ${r.pct}%`).join(', ')}`}
            >
              {rows.map((r) => (
                <span key={r.group} style={{ width: `${r.pct}%`, background: r.color }} />
              ))}
            </div>
            <p className="mt-1.5 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[12px] text-sub">
              {rows.map((r) => (
                <span key={r.group} className="flex items-center gap-1 whitespace-nowrap">
                  <span
                    className="inline-block h-2 w-2 rounded-sm"
                    style={{ background: r.color }}
                  />
                  {r.label} <b className="tnum font-semibold text-ink">{r.pct}%</b>
                </span>
              ))}
            </p>
          </div>
        )}
      </button>
      {/* 누구 이름으로 — 10년 목표 대신 아내·남편 자산 비율 (2026-12-21 결영 의견) */}
      {owned.length > 1 && (
        <button
          onClick={onOpen}
          className="block w-full border-t border-line px-4 py-3 text-left active:bg-bg"
        >
          <p className="mb-1.5 text-[13px] font-bold text-ink">
            누구 이름으로
            {debts > 0 && (
              <span className="ml-1 text-[12px] font-medium text-cap">대출 빼기 전</span>
            )}
          </p>
          <div
            className="flex h-2 overflow-hidden rounded-full bg-line"
            role="img"
            aria-label={`누구 이름으로: ${owned.map((o) => `${o.name} ${o.pct}%`).join(', ')}`}
          >
            {owned.map((o) => (
              <span
                key={o.name}
                style={{ width: `${Math.max(1, o.pct)}%`, background: ownerColor(o.name) }}
              />
            ))}
          </div>
          <p className="mt-1.5 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[12px] text-sub">
            {owned.map((o) => (
              <span key={o.name} className="flex items-center gap-1 whitespace-nowrap">
                <span
                  className="inline-block h-2 w-2 rounded-sm"
                  style={{ background: ownerColor(o.name) }}
                />
                {o.name} <b className="tnum font-semibold text-ink">{abbreviateKRW(o.amount)}</b>
                <span className="tnum text-cap">{o.pct}%</span>
              </span>
            ))}
          </p>
        </button>
      )}
    </Card>
  )
}

/** ② 수입 · 지출 · 저축·투자 — 기존 홈 링 이름 그대로 */
export function FlowCards({
  income,
  incomeByMember,
  memberNames,
  expense,
  budget,
  savingInvest,
  savingInvestRate,
  onOpen,
}: {
  income: number
  incomeByMember: [number, number]
  memberNames: [string, string]
  expense: number
  budget: { planned: number; actual: number }
  savingInvest: number
  savingInvestRate: number
  onOpen: () => void
}) {
  const budgetPct = budget.planned > 0 ? Math.round((budget.actual / budget.planned) * 100) : null
  // 사람마다 한 줄 — '아내 300만원'이 '아/내'로 끊기지 않게
  const people = ([0, 1] as const)
    .filter((i) => incomeByMember[i] > 0)
    .map((i) => (
      <span key={i} className="block whitespace-nowrap">
        {memberNames[i]} {abbreviateKRW(incomeByMember[i])}
      </span>
    ))
  const cell = (label: string, value: string, sub: ReactNode, tone = 'text-ink') => (
    <button
      onClick={onOpen}
      className="flex min-w-0 flex-col rounded-card bg-card px-3 py-3 text-left shadow-card active:bg-bg"
    >
      <span className="text-[12px] font-medium text-cap">{label}</span>
      <span className={`tnum mt-0.5 truncate text-[17px] font-extrabold ${tone}`}>{value}</span>
      <span className="tnum mt-0.5 text-[11px] leading-snug text-sub">{sub}</span>
    </button>
  )
  return (
    <div className="grid grid-cols-3 gap-2">
      {cell('수입', abbreviateKRW(income), people.length ? people : '들어오는 돈')}
      {cell(
        '지출',
        abbreviateKRW(expense),
        budgetPct === null ? '예산 없음' : `예산 대비 지출 ${budgetPct}%`,
        budgetPct !== null && budgetPct > 100 ? 'text-danger' : 'text-ink',
      )}
      {cell(
        '저축·투자',
        abbreviateKRW(savingInvest),
        `저축·투자율 ${Math.round(savingInvestRate * 100)}%`,
      )}
    </div>
  )
}

const STATUS_STYLE: Record<GaugeStatus, { bar: string }> = {
  safe: { bar: 'bg-[#22C55E]' },
  warn: { bar: 'bg-[#F5A623]' },
  over: { bar: 'bg-danger' },
}

/** ③ 이번 달 변동지출 — 합계 줄 + 고른 종류마다 게이지 */
export function VariableGaugeCard({
  title,
  total,
  rows,
  future,
  onRow,
  onPick,
}: {
  /** '이번 달 변동지출' / '12월 변동지출' / '2026년 변동지출' */
  title: string
  total: { planned: number; actual: number }
  rows: HomeCatRow[]
  /** 아직 오지 않은 달 — 예산만 보인다 */
  future?: boolean
  onRow: (category: string) => void
  onPick: () => void
}) {
  const over = total.planned > 0 && total.actual > total.planned
  return (
    <Card>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[15px] font-bold text-ink">{title}</p>
        <span className="tnum text-[12.5px] font-bold text-ink">
          {won(total.actual)}
          {total.planned > 0 && (
            <span className="font-medium text-cap"> / {won(total.planned)}</span>
          )}
        </span>
      </div>
      <p className="mt-0.5 text-[11.5px] text-cap">
        {total.planned <= 0
          ? '예산 없음'
          : over
            ? `예산보다 ${won(total.actual - total.planned)} 넘었어요`
            : future
              ? '아직 오지 않은 달이에요 · 예산만 보여요'
              : `기록한 만큼 채워져요 · ${won(total.planned - total.actual)} 남음`}
      </p>

      <div className="mt-3 space-y-3">
        {rows.map((r) => {
          const st = r.status ? STATUS_STYLE[r.status] : null
          const width = r.pct === null ? 0 : Math.min(100, r.pct)
          return (
            <button
              key={r.category}
              onClick={() => onRow(r.category)}
              className="block w-full text-left"
              aria-label={`${r.category} ${r.pct === null ? '예산 없음' : `예산 대비 지출 ${r.pct}%${r.status === 'safe' ? '' : ` ${STATUS_LABEL[r.status!]}`}`}`}
            >
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[13.5px] font-medium text-ink">{r.category}</span>
                {/* 상태는 글자 없이 막대 색으로만 — 초록·주황·빨강 (2026-12-21 결영 의견) */}
                {r.pct === null && <span className="text-[11.5px] text-cap">예산 없음</span>}
              </div>
              {r.pct !== null && st && (
                <div className="h-2 overflow-hidden rounded-full bg-line">
                  <div className={`h-full rounded-full ${st.bar}`} style={{ width: `${width}%` }} />
                </div>
              )}
              <p
                className={`tnum mt-1 text-[11.5px] ${r.status === 'over' ? 'font-semibold text-danger' : 'text-sub'}`}
              >
                {r.pct === null ? (
                  `${won(r.actual)} 썼어요`
                ) : (
                  <>
                    {won(r.actual)} / 예산 {won(r.planned)} ·{' '}
                    {r.left >= 0 ? `${won(r.left)} 남음` : `${won(-r.left)} 초과`} · {r.pct}%
                  </>
                )}
              </p>
            </button>
          )
        })}
      </div>

      <button
        onClick={onPick}
        className="mt-3 flex w-full items-center justify-center gap-0.5 border-t border-line pt-2.5 text-[12px] font-medium text-cap"
      >
        홈에 보여줄 변동지출 <ChevronRight size={14} />
      </button>
    </Card>
  )
}
