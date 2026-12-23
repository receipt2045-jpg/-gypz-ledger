// ── 1년 돌아보고 새해 목표 (2026-12-24) ──
// 카드 파일이나 적어 둔 소비 기록을 달·분류로 모아 월평균과 저축률을 낸다. 소비 기록·정산은 바꾸지 않는다.
import { emptyItem, summarize } from './carryover'
import { confessSums, parseHintKey, ymOfIso } from './confessLedger'
import { NO_SPEND } from './constants'
import { guessSpendCategory } from './confessParser'
import { currentYm, shiftYm, ymOfDay } from './format'
import type { CardTx } from './cardFile'
import type {
  Categories, Confession, MonthlyLedger, YearGoal, YearGoalCat, YearGoalCut,
} from '../types'

export type SpendKind = 'fixed' | 'variable'
export interface SpendCat {
  category: string
  kind: SpendKind
}
/** 달·분류로 모은 한 덩어리 */
export interface SpendCell extends SpendCat {
  ym: string
  amount: number
}

/** 홈 카드를 여는 기간 — 2027년 1월 31일까지만 (결영: "이번만 잠시") */
export function yearGoalOpen(now = new Date()): boolean {
  return now < new Date(2027, 1, 1)
}

/** 목표를 넣을 달 — 12월이면 새해 1월, 아니면 이번 달 */
export function goalMonth(now = currentYm()): string {
  return now.endsWith('-12') ? shiftYm(now, 1) : now
}

/** 가게 이름 비교용 — 분류 사전에도 이 모양으로 적는다 */
export const shopKey = (name: string) =>
  name.replace(/\(주\)|㈜|주식회사|\s/g, '').trim()

/** 우리집이 가르친 가게가 먼저, 그다음 내장 사전 */
export function classifyShop(
  name: string,
  categories: Categories,
  aliases: Record<string, string>,
): SpendCat | null {
  const learned = aliases[shopKey(name)]
  if (learned)
    for (const kind of ['variable', 'fixed'] as const)
      if (categories[kind].includes(learned)) return { category: learned, kind }
  return guessSpendCategory(name, categories, aliases)
}

const SURNAME = /^[김이박최정강조윤장임한오서신권황안송전홍유고문양손배백허남심노]/
/** AI에 물어봐도 되는 이름인지 — 사람 이름 같거나 번호가 든 건 보내지 않는다 */
export function safeToAsk(name: string): boolean {
  const key = shopKey(name)
  return !(/^[가-힣]{3}$/.test(key) && SURNAME.test(key)) && !/\d{4,}/.test(key.replace(/-/g, ''))
}

export interface Shop {
  key: string
  name: string
  total: number
  count: number
}

export function shopsOf(txs: CardTx[]): Shop[] {
  const map = new Map<string, Shop>()
  for (const t of txs) {
    const key = shopKey(t.merchant)
    const s = map.get(key) ?? { key, name: t.merchant, total: 0, count: 0 }
    s.total += t.amount
    s.count++
    map.set(key, s)
  }
  return [...map.values()].sort((a, b) => b.total - a.total)
}

const FALLBACK: SpendCat = { category: '기타', kind: 'variable' }

export function cellsFromTxs(txs: CardTx[], picks: Record<string, SpendCat | null>): SpendCell[] {
  return txs.map((t) => ({
    ...(picks[shopKey(t.merchant)] ?? FALLBACK),
    ym: ymOfDay(t.date),
    amount: t.amount,
  }))
}

/**
 * 모아불리에 적어 둔 것 — 정산에 넣은 금액이 있으면 그것, 없으면 소비 기록 합계.
 * 둘을 더하면 같은 돈을 두 번 센다. 예산만 세운 금액은 쓴 돈이 아니라 안 센다.
 */
export function cellsFromRecords(ledgers: MonthlyLedger[], confessions: Confession[]): SpendCell[] {
  const yms = new Set([...ledgers.map((l) => l.ym), ...confessions.map((c) => ymOfIso(c.createdAt))])
  const out: SpendCell[] = []
  for (const ym of yms) {
    const sums = new Map<string, number>()
    for (const [key, v] of confessSums(confessions, ym)) sums.set(key, v)
    const settled = new Map<string, number>()
    for (const it of ledgers.find((l) => l.ym === ym)?.items ?? []) {
      if (it.actual <= 0) continue
      const key = `${it.member}:${it.group}:${it.category}`
      settled.set(key, (settled.get(key) ?? 0) + it.actual)
    }
    for (const [key, amount] of new Map([...sums, ...settled])) {
      const { group, category } = parseHintKey(key)
      if ((group === 'fixed' || group === 'variable') && category !== NO_SPEND && amount > 0)
        out.push({ ym, kind: group, category, amount })
    }
  }
  return out
}

export interface Review {
  months: { ym: string; total: number }[]
  /** 월평균 큰 순서 */
  cats: YearGoalCat[]
  average: number
}

/**
 * 자료가 있는 가장 최근 달부터 12개월. 앞날은 빼고, 자료 있는 달 수로 나눈다.
 * 아직 안 끝난 이번 달은 평균을 낮추니 뺀다 — 정산을 마쳤거나(nowDone) 이번 달 자료뿐이면 쓴다.
 */
export function reviewOf(cells: SpendCell[], nowDone = false, now = currentYm()): Review {
  const upToNow = cells.filter((c) => c.ym <= now)
  const ended = upToNow.filter((c) => c.ym < now)
  const past = nowDone || !ended.length ? upToNow : ended
  const last = past.reduce((m, c) => (c.ym > m ? c.ym : m), '')
  if (!last) return { months: [], cats: [], average: 0 }
  const from = shiftYm(last, -11)
  const used = past.filter((c) => c.ym >= from)
  const byYm = new Map<string, number>()
  const byCat = new Map<string, YearGoalCat>()
  for (const c of used) {
    byYm.set(c.ym, (byYm.get(c.ym) ?? 0) + c.amount)
    const key = `${c.kind}:${c.category}`
    const cat = byCat.get(key) ?? { category: c.category, kind: c.kind, average: 0 }
    cat.average += c.amount
    byCat.set(key, cat)
  }
  const n = byYm.size
  const months = [...byYm].map(([ym, total]) => ({ ym, total })).sort((a, b) => a.ym.localeCompare(b.ym))
  return {
    months,
    cats: [...byCat.values()]
      .map((c) => ({ ...c, average: Math.round(c.average / n) }))
      .filter((c) => c.average > 0)
      .sort((a, b) => b.average - a.average),
    average: Math.round(months.reduce((s, m) => s + m.total, 0) / n),
  }
}

/** 평균보다 15% 넘게 쓴 달, 많은 순서로 둘까지 */
export function peakMonths(r: Review): string[] {
  return r.months
    .filter((m) => m.total > r.average * 1.15)
    .sort((a, b) => b.total - a.total)
    .slice(0, 2)
    .map((m) => m.ym)
}

/** 매달 나가는 돈 — 한 달에 한 번씩, 석 달 이상 잇달아, 금액 차이 10% 안 */
export function recurringShops(txs: CardTx[]): { name: string; amount: number }[] {
  const by = new Map<string, CardTx[]>()
  for (const t of txs) by.set(shopKey(t.merchant), [...(by.get(shopKey(t.merchant)) ?? []), t])
  const out: { name: string; amount: number }[] = []
  for (const list of by.values()) {
    const s = [...list].sort((a, b) => a.date.localeCompare(b.date))
    const yms = s.map((t) => ymOfDay(t.date))
    if (s.length < 3 || new Set(yms).size !== s.length) continue
    if (yms.some((ym, i) => i > 0 && ym !== shiftYm(yms[i - 1], 1))) continue
    const lastAmount = s[s.length - 1].amount
    if (lastAmount <= 0 || s.some((t) => Math.abs(t.amount - lastAmount) > lastAmount * 0.1)) continue
    out.push({ name: s[0].merchant, amount: lastAmount })
  }
  return out.sort((a, b) => b.amount - a.amount)
}

/** 같은 기간 가계부의 한 달 평균 수입·저축(투자 포함). 수입이 있는 달만 본다 */
export function ledgerAverages(ledgers: MonthlyLedger[], yms: string[]) {
  const sums = ledgers
    .filter((l) => yms.includes(l.ym))
    .map(summarize)
    .filter((s) => s.income > 0)
  if (!sums.length) return { income: 0, saving: 0 }
  const avg = (f: (s: (typeof sums)[number]) => number) =>
    Math.round(sums.reduce((a, s) => a + f(s), 0) / sums.length)
  return { income: avg((s) => s.income), saving: avg((s) => s.saving + s.investment) }
}

/** 앱의 다른 화면과 같은 저축률 — (저축 + 투자) ÷ 수입, 정수 % */
export function savingPct(income: number, saving: number): number {
  return income > 0 ? Math.round((saving / income) * 100) : 0
}

const MAN = 10_000
/** 10% 줄인 값 — 만원 밑은 버려서 꼭 줄어들게 */
export const tenOff = (won: number) => Math.floor((won * 0.9) / MAN) * MAN

/** 처음 제안 — 변동지출 상위 3개를 10%씩, 만원 단위로 */
export function suggestCuts(cats: YearGoalCat[]): YearGoalCut[] {
  return cats
    .filter((c) => c.kind === 'variable' && c.category !== '기타' && c.average >= 5 * MAN)
    .slice(0, 3)
    .map((c) => ({
      category: c.category,
      from: c.average,
      to: tenOff(c.average),
    }))
}

export const cutTotal = (cuts: YearGoalCut[]) =>
  cuts.reduce((s, c) => s + Math.max(0, c.from - c.to), 0)

/** 목표를 그 달 예산에 — 나눠 가진 분류는 지금 비율대로. 고르지 않은 항목은 그대로 */
export function applyCuts(ledger: MonthlyLedger, cuts: YearGoalCut[], me: 1 | 2): MonthlyLedger {
  let items = ledger.items
  for (const cut of cuts) {
    const rows = items.filter((it) => it.group === 'variable' && it.category === cut.category)
    if (!rows.length) {
      items = [...items, { ...emptyItem('variable', cut.category, me), planned: cut.to }]
      continue
    }
    const sum = rows.reduce((s, it) => s + it.planned, 0)
    let left = cut.to
    const next = new Map<string, number>()
    rows.forEach((it, i) => {
      const v =
        i === rows.length - 1
          ? left
          : Math.round((cut.to * (sum > 0 ? it.planned / sum : 1 / rows.length)) / 1000) * 1000
      const planned = Math.min(left, v)
      next.set(it.id, planned)
      left -= planned
    })
    items = items.map((it) => (next.has(it.id) ? { ...it, planned: next.get(it.id)! } : it))
  }
  return { ...ledger, items }
}

/** 예산에 넣을 것 — 이미 목표보다 낮게 잡은 분류는 올리지 않는다 */
export const cutsForBudget = (ledger: MonthlyLedger, cuts: YearGoalCut[]) =>
  cuts.filter((c) => {
    const now = plannedOf(ledger, c.category)
    return now === 0 || now > c.to
  })

export const plannedOf = (ledger: MonthlyLedger, category: string) =>
  ledger.items
    .filter((it) => it.group === 'variable' && it.category === category)
    .reduce((s, it) => s + it.planned, 0)

/** 레포트 이름표 — 남과 비교하지 않고 우리집 저축률만 본다 */
export function reportTitle(pct: number): string {
  if (pct >= 50) return '절반 넘게 모으는 집'
  if (pct >= 30) return '야무지게 모으는 집'
  if (pct >= 10) return '차곡차곡 모으는 집'
  return '이제부터 모으는 집'
}

export function goalPct(g: YearGoal): number {
  return savingPct(g.income, g.saving + cutTotal(g.cuts))
}
