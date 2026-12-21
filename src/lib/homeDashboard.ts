import { budgetCats, type CatBudget } from '../components/BudgetBars'
import { effectiveAmount, summarize, type LedgerSummary } from './carryover'
import { confessSums } from './confessLedger'
import type { Confession, MonthlyLedger } from '../types'

/**
 * 홈 대시보드 (2026-12-21 2안 — 홈 = 자산·소비 대시보드) 계산.
 * 새 계산은 만들지 않는다: 가계부의 '예산 대비 지출'(budgetCats)과 홈 링(summarize)을 그대로 모은다.
 */

/** 홈 기간 — 한 달(한 달 시작일 기준) 또는 그해 1월부터 보는 달까지(연간 리포트) */
export type HomePeriod = 'month' | 'year'

/** 변동지출 항목 상태 — 80% 미만 안전, 80~99% 주의, 100% 이상 초과 */
export type GaugeStatus = 'safe' | 'warn' | 'over'

export const STATUS_LABEL: Record<GaugeStatus, string> = {
  safe: '안전',
  warn: '주의',
  over: '초과',
}

/** 예산 대비 지출 % — 정수로 내림(99.6%가 '100%·초과'로 보이지 않게). 예산이 없으면 null */
export function spendPct(planned: number, actual: number): number | null {
  if (planned <= 0) return null
  return Math.floor((actual / planned) * 100)
}

export function gaugeStatus(pct: number): GaugeStatus {
  return pct >= 100 ? 'over' : pct >= 80 ? 'warn' : 'safe'
}

/** 홈에 처음 보여줄 개수 */
export const HOME_CATS_MAX = 5

/**
 * 홈 '이번 달 변동지출'에 띄울 종류.
 * 설정에서 고른 게 있으면 그 순서대로(지금 카테고리 목록에 남아 있는 것만), 없으면 예산 큰 5개.
 * 빈 배열을 골라 두면 카드를 숨긴다.
 */
export function pickHomeCats(
  variableCategories: string[],
  cats: CatBudget[],
  picked?: string[],
): string[] {
  if (picked) return picked.filter((c) => variableCategories.includes(c)).slice(0, HOME_CATS_MAX)
  return cats
    .filter((c) => c.planned > 0)
    .sort((a, b) => b.planned - a.planned)
    .slice(0, HOME_CATS_MAX)
    .map((c) => c.category)
}

export interface HomeCatRow {
  category: string
  planned: number
  actual: number
  /** 예산 − 지출 (음수면 초과) */
  left: number
  pct: number | null
  status: GaugeStatus | null
}

export function homeCatRows(names: string[], cats: CatBudget[]): HomeCatRow[] {
  const byName = new Map(cats.map((c) => [c.category, c]))
  return names.map((category) => {
    const c = byName.get(category)
    const planned = c?.planned ?? 0
    const actual = c?.actual ?? 0
    const pct = spendPct(planned, actual)
    return {
      category,
      planned,
      actual,
      left: planned - actual,
      pct,
      status: pct === null ? null : gaugeStatus(pct),
    }
  })
}

/** 보는 기간의 달들 — 한 달이면 그 달, 연간이면 그해 1월부터 그 달까지 */
export function periodYms(ym: string, period: HomePeriod): string[] {
  if (period === 'month') return [ym]
  const [y, m] = ym.split('-').map(Number)
  return Array.from({ length: m }, (_, i) => `${y}-${String(i + 1).padStart(2, '0')}`)
}

export interface HomePeriodNumbers {
  summary: LedgerSummary
  /** 수입 — 구성원 1·2 몫 */
  incomeByMember: [number, number]
  /** 고정비+변동비 (가계부 '예산 대비 지출'과 같은 계산) */
  budget: { planned: number; actual: number }
  /** 변동지출 카테고리별 예산·지출 */
  variableCats: CatBudget[]
  variable: { planned: number; actual: number }
}

const ZERO: LedgerSummary = {
  income: 0,
  saving: 0,
  investment: 0,
  fixed: 0,
  variable: 0,
  expense: 0,
  surplus: 0,
  savingInvestRate: 0,
}

/**
 * 기간 숫자 모으기.
 * 한 달: 넘겨받은 그 달 가계부(resolveLedger 결과 — 홈 링과 같다).
 * 연간: 그해 실제로 있는 달 가계부만 더한다(연간 리포트와 같은 기준 — 비어 있는 달을 앞달로 채우지 않는다).
 */
export function periodNumbers(
  ledgersByYm: (ym: string) => MonthlyLedger | undefined,
  confessions: Confession[],
  yms: string[],
): HomePeriodNumbers {
  const s = { ...ZERO }
  const incomeByMember: [number, number] = [0, 0]
  const budget = { planned: 0, actual: 0 }
  const variable = { planned: 0, actual: 0 }
  const catMap = new Map<string, CatBudget>()
  for (const ym of yms) {
    const l = ledgersByYm(ym)
    if (!l) continue
    const one = summarize(l)
    s.income += one.income
    s.saving += one.saving
    s.investment += one.investment
    s.fixed += one.fixed
    s.variable += one.variable
    s.expense += one.expense
    s.surplus += one.surplus
    for (const it of l.items) {
      if (it.group === 'income') incomeByMember[it.member - 1] += effectiveAmount(it, l.closed)
    }
    const confessed = confessSums(confessions, ym)
    const all = budgetCats(l.items, confessed, l.settledMembers ?? [], l.closed)
    budget.planned += all.planned
    budget.actual += all.actual
    const v = budgetCats(l.items, confessed, l.settledMembers ?? [], l.closed, 'variable')
    variable.planned += v.planned
    variable.actual += v.actual
    for (const c of v.cats) {
      const cur = catMap.get(c.category) ?? { category: c.category, planned: 0, actual: 0 }
      cur.planned += c.planned
      cur.actual += c.actual
      catMap.set(c.category, cur)
    }
  }
  s.savingInvestRate = s.income > 0 ? (s.saving + s.investment) / s.income : 0
  return {
    summary: s,
    incomeByMember,
    budget,
    variableCats: [...catMap.values()],
    variable,
  }
}
