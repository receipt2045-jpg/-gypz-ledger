import { effectiveAmount } from './carryover'
import { parseHintKey } from './confessLedger'
import type { CategoryGroup, MonthlyLedger } from '../types'

/**
 * 정산 전, 소비 기록까지 넣어 본 이 달 숫자 (2027-01-01 초보자 검수).
 * "통신·보험을 고정지출로 적었는데 고정비 칸이 0만", "남는 돈 380만원이 실제로 쓴 돈이 아니라 예산으로 셈한 것".
 * - 변동지출: 지금까지 기록한 만큼
 * - 수입·저축·투자·고정지출: 아직 안 적은 것도 나갈(들어올) 돈이라 예산과 기록 중 큰 쪽
 * 종류별로 두 사람을 합쳐 견준다 — 예산은 남편 칸, 기록은 아내가 적은 통신비를 두 번 세지 않게.
 * 정산한 사람 몫은 정산 금액 그대로.
 */
export function soFar(ledger: MonthlyLedger, confessed: Map<string, number>) {
  const settled = new Set(ledger.settledMembers ?? [])
  const sum = { income: 0, saving: 0, investment: 0, fixed: 0, variable: 0 }
  const open = new Map<string, { group: CategoryGroup; plan: number; log: number }>()
  const at = (group: CategoryGroup, category: string) => {
    const key = `${group}:${category}`
    const cur = open.get(key) ?? { group, plan: 0, log: 0 }
    open.set(key, cur)
    return cur
  }
  for (const it of ledger.items) {
    if (ledger.closed || settled.has(it.member)) sum[it.group] += it.actual
    else
      at(it.group, it.category).plan +=
        it.group === 'variable' ? it.actual : effectiveAmount(it, false)
  }
  if (!ledger.closed)
    for (const [key, amount] of confessed) {
      const { member, group, category } = parseHintKey(key)
      if (!settled.has(member as 1 | 2)) at(group, category).log += amount
    }
  for (const { group, plan, log } of open.values()) sum[group] += Math.max(plan, log)
  return {
    ...sum,
    left: sum.income - sum.saving - sum.investment - sum.fixed - sum.variable,
  }
}
