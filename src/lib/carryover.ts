import type { AssetItem, AssetSnapshot, BudgetItem, CategoryGroup, MonthlyLedger } from '../types'
import { GROUP_ORDER } from './constants'
import { shiftYm, currentYm } from './format'

/** 간단 uuid (crypto 지원 없을 때 fallback) */
export function genId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }
  // 구형 브라우저(iOS 15.3 이하 등) — occasions.id가 uuid 컬럼이라
  // uuid 형식이 아니면 서버 저장이 계속 실패한다
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

/** 고정 성격 그룹: 값이 매달 이월되는 그룹 */
const FIXED_LIKE: CategoryGroup[] = ['income', 'saving', 'investment', 'fixed']
export function isFixedLike(group: CategoryGroup): boolean {
  return FIXED_LIKE.includes(group)
}

/**
 * 직전 월의 items로부터 새 달 items 파생 (이월 규칙 적용)
 *
 * ID에 인덱스를 붙이는 이유:
 * (그룹·카테고리·구성원)만으로 만들면 같은 카테고리를 두 개 쓰는 가구
 * (예: '부수입' 20만 + '부수입' 5만)에서 ID가 겹친다. 그러면 React key가
 * 충돌해 행이 엉뚱하게 보이고, 금액 수정·삭제가 두 행에 같이 먹는다.
 * 인덱스는 배열 순서가 유지되는 한 렌더마다 동일해서 입력 포커스도 안 튄다.
 */
export function deriveItemsFromPrevious(
  prevItems: BudgetItem[],
  ym: string,
  /** 정산을 끝낸 달이면 0원도 답이다 (해지한 보험). 끝내기 전의 0원은 '아직 안 적음'이라 계획값을 쓴다 */
  prevClosed = false,
): BudgetItem[] {
  return prevItems.map((it, i) => {
    const id = `${ym}-${it.group}-${it.category}-${it.member}-${i}`
    const base = effectiveAmount(it, prevClosed)
    if (isFixedLike(it.group)) {
      // income/saving/investment/fixed: planned = actual = 지난달 값
      return { ...it, id, planned: base, actual: base }
    }
    // variable: planned = 지난달 planned, actual = 0
    return { ...it, id, planned: it.planned, actual: 0 }
  })
}

/**
 * 저장용 병합: 배우자 항목은 base(서버) 것을, 내 항목만 내 편집본을 쓴다.
 *
 * 정산 화면의 items는 진입 시점 스냅샷이라, 그사이 배우자가 다른 기기에서
 * 저장했으면 통째로 덮어쓰게 된다. 화면에서 편집 가능한 건 내 항목뿐이므로
 * 그 부분만 교체하는 게 안전하다.
 */
export function mergeMemberItems(
  baseItems: BudgetItem[],
  myItems: BudgetItem[],
  member: 1 | 2,
): BudgetItem[] {
  return [
    ...baseItems.filter((it) => it.member !== member),
    ...myItems.filter((it) => it.member === member),
  ]
}

/** ledgers 배열에서 ym 이하의 가장 최근 ledger 찾기 */
function findLatestBefore(ledgers: MonthlyLedger[], ym: string): MonthlyLedger | undefined {
  const before = ledgers.filter((l) => l.ym < ym).sort((a, b) => (a.ym < b.ym ? 1 : -1))
  return before[0]
}

/**
 * ym에 해당하는 ledger를 반환. 없으면 직전 월에서 파생(persist 안 함, 뷰 전용).
 * 아무 데이터도 없으면 빈 ledger.
 */
export function resolveLedger(ledgers: MonthlyLedger[], ym: string): MonthlyLedger {
  const existing = ledgers.find((l) => l.ym === ym)
  if (existing) return existing

  const prev = findLatestBefore(ledgers, ym)
  if (prev) {
    return {
      ym,
      items: deriveItemsFromPrevious(prev.items, ym, prev.closed),
      closed: false,
      ...(prev.contributions ? { contributions: { ...prev.contributions } } : {}),
    }
  }
  return { ym, items: [], closed: false }
}

/**
 * 자산 스냅샷 파생: 직전 스냅샷 구조 복사(금액은 유지, 이후 갱신)
 *
 * id에 순번을 넣는 이유: 예전엔 `${ym}-${name}`이라 '미국주식'처럼 같은 이름의
 * 계좌가 둘이면 id가 겹쳤고, mergeAssets가 겹친 id를 각각 복사해 넣어
 * 저장할 때마다 항목이 불어났다.
 */
export function deriveAssetsFromPrevious(prevItems: AssetItem[], ym: string): AssetItem[] {
  return prevItems.map((it, i) => ({
    ...it,
    id: `${ym}-${i}-${it.name}`,
  }))
}

/** id가 겹친 항목을 걷어낸다 (먼저 온 것을 남긴다) — 옛 중복 데이터 복구용 */
export function dedupeById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>()
  return items.filter((it) => {
    if (seen.has(it.id)) return false
    seen.add(it.id)
    return true
  })
}

/**
 * 자산 3-way 병합: 화면을 열어둔 사이 배우자가 추가한 자산을 지켜준다.
 *
 * 자산은 items처럼 구성원으로 나뉘지 않아(공동·자녀 계좌가 있다) 소유자로
 * 가를 수 없다. 대신 화면에 처음 불러온 목록(baseline)과 비교해서,
 * 서버에는 있는데 baseline엔 없는 항목 = 그사이 배우자가 추가한 것으로 보고 남긴다.
 *
 * @param server   저장 직전 서버에서 다시 읽은 목록
 * @param baseline 이 화면에 처음 불러왔던 목록
 * @param mine     지금 화면의 편집 결과
 */
export function mergeAssets(
  server: AssetItem[],
  baseline: AssetItem[],
  mine: AssetItem[],
): AssetItem[] {
  const baselineIds = new Set(baseline.map((it) => it.id))
  const mineById = new Map(mine.map((it) => [it.id, it]))
  const serverIds = new Set(server.map((it) => it.id))

  const out: AssetItem[] = []
  for (const s of server) {
    const edited = mineById.get(s.id)
    if (edited)
      out.push(edited) // 내가 고친 것 → 내 값
    else if (!baselineIds.has(s.id)) out.push(s) // 배우자가 새로 넣은 것 → 지킨다
    // baseline에 있었는데 내 목록엔 없다 = 내가 지운 것 → 버린다
  }
  for (const m of mine) {
    if (!serverIds.has(m.id)) out.push(m) // 내가 새로 넣은 것
  }
  // 서버에 겹친 id가 있으면 위 반복이 같은 항목을 여러 번 넣는다. 마지막에 한 번 걸러준다.
  return dedupeById(out)
}

function findLatestSnapshotBefore(
  snapshots: AssetSnapshot[],
  ym: string,
): AssetSnapshot | undefined {
  const before = snapshots.filter((s) => s.ym <= ym).sort((a, b) => (a.ym < b.ym ? 1 : -1))
  return before[0]
}

export function resolveSnapshot(snapshots: AssetSnapshot[], ym: string): AssetSnapshot {
  const existing = snapshots.find((s) => s.ym === ym)
  // 이번 달을 정산한 뒤 넣은 자산이 다음 달로 저장된 집 (2026-12-22 초보자 검수) — 이번 달이 비어 있으면
  // 그 자산을 보여 준다. 저장된 건 옮기지 않는다
  if (
    !existing?.items.length &&
    ym === currentYm() &&
    !snapshots.some((s) => s.ym < ym && s.items.length > 0)
  ) {
    const later = snapshots
      .filter((s) => s.ym > ym && s.items.length > 0)
      .sort((a, b) => (a.ym < b.ym ? -1 : 1))[0]
    if (later) return { ym, items: dedupeById(later.items) }
  }
  // 이미 불어난 데이터는 읽는 순간 걷어낸다 — 다음 저장 때 정리된 채로 올라간다
  if (existing) return { ...existing, items: dedupeById(existing.items) }

  const prev = findLatestSnapshotBefore(snapshots, ym)
  if (prev) {
    return { ym, items: deriveAssetsFromPrevious(prev.items, ym) }
  }
  return { ym, items: [] }
}

/** 결산 완료면 actual, 아니면 planned 를 유효값으로 사용 */
/**
 * 화면·합계에 쓰는 금액.
 * 결산 완료면 실제값. 아니면 실제값이 있으면 실제값, 없으면 계획값.
 *
 * 예전엔 결산 전이면 무조건 계획값이었다. 그러면 한 사람만 정산한 달에
 * 그 사람이 정산 중에 넣은 항목(planned=0·actual=금액)이 합계·목록·막대에서
 * 전부 사라진다. 제보 두 건("고정비 점검에 남편 것만", "예산 대비 지출도 남편 것만")이
 * 모두 여기서 났다. 정산한 사람 것은 실제값으로, 아직인 사람 것은 계획값으로 본다.
 */
export function effectiveAmount(item: BudgetItem, closed: boolean): number {
  return closed ? item.actual : item.actual || item.planned
}

/** 그룹별 유효 합계 */
export function sumGroup(ledger: MonthlyLedger, group: CategoryGroup): number {
  return ledger.items
    .filter((it) => it.group === group)
    .reduce((acc, it) => acc + effectiveAmount(it, ledger.closed), 0)
}

/** planned 합계 (그룹) */
export function sumGroupPlanned(ledger: MonthlyLedger, group: CategoryGroup): number {
  return ledger.items.filter((it) => it.group === group).reduce((acc, it) => acc + it.planned, 0)
}

/** actual 합계 (그룹) */
export function sumGroupActual(ledger: MonthlyLedger, group: CategoryGroup): number {
  return ledger.items.filter((it) => it.group === group).reduce((acc, it) => acc + it.actual, 0)
}

export interface LedgerSummary {
  income: number
  saving: number
  investment: number
  fixed: number
  variable: number
  expense: number // fixed + variable
  surplus: number // income - saving - investment - expense
  savingInvestRate: number // (saving + investment) / income
}

export function summarize(ledger: MonthlyLedger): LedgerSummary {
  const income = sumGroup(ledger, 'income')
  const saving = sumGroup(ledger, 'saving')
  const investment = sumGroup(ledger, 'investment')
  const fixed = sumGroup(ledger, 'fixed')
  const variable = sumGroup(ledger, 'variable')
  const expense = fixed + variable
  const surplus = income - saving - investment - expense
  const savingInvestRate = income > 0 ? (saving + investment) / income : 0
  return { income, saving, investment, fixed, variable, expense, surplus, savingInvestRate }
}

/** 순자산 = 자산 합 - 부채 합 */
export function netWorthOf(snapshot: AssetSnapshot): number {
  return snapshot.items.reduce((acc, it) => acc + (it.kind === 'asset' ? it.amount : -it.amount), 0)
}

export function totalAssets(snapshot: AssetSnapshot): number {
  return snapshot.items.filter((it) => it.kind === 'asset').reduce((acc, it) => acc + it.amount, 0)
}

export function totalDebts(snapshot: AssetSnapshot): number {
  return snapshot.items.filter((it) => it.kind === 'debt').reduce((acc, it) => acc + it.amount, 0)
}

/** 최근 count개월 순자산 시계열 (ym 포함, 과거→현재 순) */
export function netWorthSeries(
  snapshots: AssetSnapshot[],
  endYm: string,
  count: number,
): { ym: string; value: number }[] {
  const out: { ym: string; value: number }[] = []
  for (let i = count - 1; i >= 0; i--) {
    const ym = shiftYm(endYm, -i)
    const snap = resolveSnapshot(snapshots, ym)
    out.push({ ym, value: netWorthOf(snap) })
  }
  return out
}

/** 존재하는 ledger들의 ym 정렬 목록 */
export function sortedYms(ledgers: MonthlyLedger[]): string[] {
  return ledgers.map((l) => l.ym).sort()
}

/** 활성 월: 가장 최근 ledger. 그게 closed면 다음 달. */
export function activeYm(ledgers: MonthlyLedger[]): string {
  if (ledgers.length === 0) return currentYm()
  const latest = [...ledgers].sort((a, b) => (a.ym < b.ym ? 1 : -1))[0]
  return latest.closed ? shiftYm(latest.ym, 1) : latest.ym
}

/** 빈 BudgetItem 생성 */
export function emptyItem(group: CategoryGroup, category: string, member: 1 | 2): BudgetItem {
  return {
    id: genId(),
    group,
    category,
    member,
    planned: 0,
    actual: 0,
  }
}

/** 그룹 순서로 items 정렬 */
export function sortItemsByGroup(items: BudgetItem[]): BudgetItem[] {
  return [...items].sort((a, b) => {
    const ga = GROUP_ORDER.indexOf(a.group)
    const gb = GROUP_ORDER.indexOf(b.group)
    if (ga !== gb) return ga - gb
    return a.member - b.member
  })
}

/** 자산 화면이 보여 주는 달 — 가장 늦은 스냅샷 달과 이번 달 중 늦은 쪽 */
export function displayYm(snapshots: AssetSnapshot[]): string {
  const now = currentYm()
  const last = snapshots.length ? snapshots[snapshots.length - 1].ym : now
  return last > now ? last : now
}

/**
 * 지금 가진 자산 — 자산 탭이 보여 주고 고치는 것과 같은 것 (2026-12-22 초보자 검수).
 * 다음 달로 저장된 자산이 있는 집은 홈과 자산 탭이 서로 다른 달을 봐서 숫자가 달랐다.
 */
export function currentAssets(snapshots: AssetSnapshot[]): AssetSnapshot {
  return resolveSnapshot(snapshots, displayYm(snapshots))
}

/**
 * 자산 등록 화면이 고칠 달 (2026-11-17).
 * 보통은 정산할 달(activeYm) — 그 뒤 달은 거기서 이어 와서 자산 탭에 그대로 보인다.
 * 그런데 대출 자동 상환·아이 통장 더하기가 그 뒤 달(이번 달)을 따로 저장해 두면,
 * 정산할 달을 고쳐도 자산 탭(이번 달)엔 안 보였다 — 그때는 자산 탭이 보여 주는 달을 고친다.
 * 이번 달 정산을 끝내면 activeYm이 다음 달이 되는데, 자산은 지금 가진 돈이라 이번 달을 넘기지 않는다 (2026-12-22).
 */
export function assetEditYm(ledgers: MonthlyLedger[], snapshots: AssetSnapshot[]): string {
  const active = activeYm(ledgers)
  const now = currentYm()
  const target = active > now ? now : active
  const shown = displayYm(snapshots)
  return snapshots.some((s) => s.ym > target && s.ym <= shown) ? shown : target
}

/**
 * 가계부 탭을 열 때 처음 보여 줄 달 (2026-11-17 점검, 11-01 의견: "로그인하면 12월부터 봐져요").
 * 지난달 정산이 남았으면 지난달, 아니면 이번 달 — 미래 달은 ▶로 넘어가서 본다.
 * 그보다 오래전에 멈춘 집은 이번 달부터 (2026-12-29: 마지막 저장이 8월이면 12월에도 8월로 열렸다).
 */
export function openingYm(ledgers: MonthlyLedger[], now: string = currentYm()): string {
  const last = shiftYm(now, -1)
  return activeYm(ledgers) === last ? last : now
}
