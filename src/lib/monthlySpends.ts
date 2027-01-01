// ── 매달 나가는 돈·할부 (2026-12-22) ──
// 의견 6건(11-20·12-12·12-15·12-16·12-18): "보험·관리비 같은 정기지출은 자동으로 적히면 좋겠어요",
// "카드 할부를 3개월로 나눠 자동으로", "구독이 여러 개라 건별로 적어 합산하고 싶어요".
// 한 번 정해 두면 그날이 지나 앱을 열 때 소비 기록에 적는다. 아이 수당 자동 기록(childRecurring)과 같은 방식 —
// 기록 id가 (규칙, 달)로 정해져 부부가 둘 다 앱을 열어도 두 번 생기지 않고,
// doneYm 덕분에 적힌 기록을 지워도 되살아나지 않는다.
import type { Confession, MonthlySpend } from '../types'
import { addMonths, lastDueYm, payDate, recurringId } from './childRecurring'
import { ymOfDate } from './format'

export type { MonthlySpend }

const monthsBetween = (a: string, b: string) => {
  const [ay, am] = a.split('-').map(Number)
  const [by, bm] = b.split('-').map(Number)
  return (by - ay) * 12 + (bm - am)
}

/** 할부면 그달이 몇 번째인지(1부터). 매달 같은 돈이면 0 */
export function installmentNo(rule: MonthlySpend, ym: string): number {
  return rule.count ? monthsBetween(rule.startYm, ym) + 1 : 0
}

/** 그달 나가는 돈. 할부는 나누어떨어지지 않는 몫을 첫 달에 붙인다(카드사와 같게). 아닌 달은 0 */
export function spendAmount(rule: MonthlySpend, ym: string): number {
  if (ym < rule.startYm) return 0
  if (!rule.count) return rule.amount
  const k = installmentNo(rule, ym)
  if (k > rule.count) return 0
  const base = Math.floor(rule.amount / rule.count)
  return k === 1 ? rule.amount - base * (rule.count - 1) : base
}

/** 할부가 끝나는 달. 매달 같은 돈이면 null */
export function lastSpendYm(rule: MonthlySpend): string | null {
  return rule.count ? addMonths(rule.startYm, rule.count - 1) : null
}

/** 날짜가 지났는데 아직 안 적은 달들 (오래된 달부터) */
export function dueSpendMonths(rule: MonthlySpend, now: Date = new Date()): string[] {
  let end = lastDueYm(rule.day, now)
  const last = lastSpendYm(rule)
  if (last && last < end) end = last
  let ym = rule.doneYm && rule.doneYm >= rule.startYm ? addMonths(rule.doneYm, 1) : rule.startYm
  const out: string[] = []
  // 아무리 길어도 20년
  for (let i = 0; ym <= end && i < 240; i++, ym = addMonths(ym, 1)) {
    if (spendAmount(rule, ym) > 0) out.push(ym)
  }
  return out
}

/** 다음에 적힐 달·날·금액 — 할부가 끝났으면 null */
export function nextSpend(
  rule: MonthlySpend,
  now: Date = new Date(),
): { ym: string; date: Date; amount: number } | null {
  let ym = addMonths(lastDueYm(rule.day, now), 1)
  if (ym < rule.startYm) ym = rule.startYm
  const amount = spendAmount(rule, ym)
  return amount > 0 ? { ym, date: payDate(ym, rule.day), amount } : null
}

const recordId = (rule: MonthlySpend, ym: string) => recurringId(`spend:${rule.id}`, ym)

/** 그달 소비 기록 한 건 */
export function spendRecord(rule: MonthlySpend, ym: string): Confession {
  const k = installmentNo(rule, ym)
  return {
    id: recordId(rule, ym),
    memberNo: rule.memberNo,
    category: rule.category,
    kind: rule.kind,
    amount: spendAmount(rule, ym),
    note: rule.count ? `${rule.label} 할부 ${k}/${rule.count}` : rule.label,
    createdAt: payDate(ym, rule.day).toISOString(),
    ...(rule.shared ? { shared: true } : {}),
    ...(rule.cardOwner ? { cardOwner: rule.cardOwner } : {}),
    ...(rule.cash ? { cash: true } : {}),
  }
}

/** 저절로 적힌 기록인가 — 통신비가 저절로 적힌 날에도 '오늘은 안 썼어요'를 누를 수 있게 */
export function isAutoSpend(c: Confession, rules: MonthlySpend[]): boolean {
  const d = new Date(c.createdAt)
  const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  return rules.some((r) => recordId(r, ym) === c.id)
}

/** 결제 알림이나 손으로 이미 적었나 — 같은 날·같은 사람·같은 금액 (다른 규칙이 적은 건 빼고) */
export function alreadyLogged(
  rec: Confession,
  confessions: Confession[],
  rules: MonthlySpend[],
): boolean {
  const day = new Date(rec.createdAt).toDateString()
  return confessions.some(
    (c) =>
      c.id === rec.id ||
      (c.amount === rec.amount &&
        c.memberNo === rec.memberNo &&
        new Date(c.createdAt).toDateString() === day &&
        !isAutoSpend(c, rules)),
  )
}

/** 가계부 달(시작일~)에 나가는 돈 — 17일에 시작하는 집의 12월에는 1월 5일 것이 들어간다 (2027-01-02) */
export function spendInMonth(rule: MonthlySpend, ym: string): number {
  return spendAmount(rule, ymOfDate(payDate(ym, rule.day)) === ym ? ym : addMonths(ym, 1))
}

/** 이번 달 나가는 돈 합계 */
export function monthlyTotal(rules: MonthlySpend[], ym: string): number {
  return rules.reduce((s, r) => s + spendInMonth(r, ym), 0)
}

// ── 목록 바꾸기 ──
// 배우자 폰에 옛 목록이 떠 있어도 서로 지우지 않게, 목록 통째가 아니라 '바꿀 것'만 서버 최신 목록에 얹는다.
export const putSpend = (rule: MonthlySpend) => (list: MonthlySpend[]) =>
  list.some((r) => r.id === rule.id)
    ? // 고치는 사이 다른 폰이 적어 둔 달(doneYm)은 더 나중 것을 남긴다 — 두 번 적히지 않게
      list.map((r) => (r.id === rule.id ? { ...rule, doneYm: later(r.doneYm, rule.doneYm) } : r))
    : [...list, rule]

export const dropSpend = (id: string) => (list: MonthlySpend[]) => list.filter((r) => r.id !== id)

export const markDone = (done: Map<string, string>) => (list: MonthlySpend[]) =>
  list.map((r) => (done.has(r.id) ? { ...r, doneYm: later(r.doneYm, done.get(r.id)) } : r))

function later(a?: string, b?: string): string | undefined {
  if (!a || !b) return a ?? b
  return a > b ? a : b
}
