import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Check, ChevronDown, ChevronLeft, ChevronRight, Copy, X } from 'lucide-react'
import AmountInput from '../components/AmountInput'
import PcShell from '../components/PcShell'
import QuickBudget, { QUICK_LIVING } from '../components/QuickBudget'
import {
  LOAN_CATEGORY,
  addLoanItems,
  loanAmountsRespectingDeletes,
  loanLedgerAmounts,
} from '../lib/loan'
import { useLedgerStore } from '../lib/store'
import { useHoldToReorder } from '../lib/holdReorder'
import * as db from '../lib/db'
import { activeYm, emptyItem, resolveLedger, resolveSnapshot } from '../lib/carryover'
import {
  abbreviateKRW,
  currentYm,
  formatComma,
  formatMonthKorean,
  periodLabel,
  shiftYm,
} from '../lib/format'
import { memberStyle } from '../lib/memberColors'
import { clearDraft, isList, isYm, readDraft, saveDraft } from '../lib/formDraft'
import {
  COLS,
  NO_CONTRIBUTIONS,
  ROWS,
  cellItems,
  cellSum,
  colOf,
  leftOf,
  mergeBudget,
  rowOf,
  sharedNeed,
  splitContributions,
  totalIncome,
  totalLeft,
  type Col,
  type RowKey,
} from '../lib/budgetPlan'
import { GROUP_LABEL, findCategoryGroup, visibleCategories } from '../lib/constants'
import type { BudgetItem, CategoryGroup, Contributions } from '../types'

const short = (n: number) => (n === 0 ? '0' : abbreviateKRW(n).replace(/원$/, ''))
const JOINT_DOT = 'bg-violet-500'

type Sel = { row: RowKey | 'con'; col: Col }

/** 고치다 만 예산표 (lib/formDraft) */
interface SavedDraft {
  /** 들어올 때의 달 — 다른 달을 열러 왔으면 이어 붙이지 않는다 */
  entryYm: string
  ym: string
  baseline: { items: BudgetItem[]; con: Contributions }
  items: BudgetItem[]
  con: Contributions
}
const DRAFT = 'budget'
const itemsOk = (v: unknown) =>
  isList(v) &&
  v.every(
    (it) =>
      typeof it.id === 'string' &&
      typeof it.category === 'string' &&
      (it.group as string) in GROUP_LABEL &&
      (it.member === 1 || it.member === 2) &&
      typeof it.planned === 'number',
  )
const conOk = (v: unknown) => {
  const c = v as Record<string, unknown> | null | undefined
  return typeof c?.[1] === 'number' && typeof c[2] === 'number'
}
const savedDraftOk = (v: Record<string, unknown>) => {
  const base = v.baseline as { items?: unknown; con?: unknown } | null | undefined
  return (
    isYm(v.entryYm) &&
    isYm(v.ym) &&
    itemsOk(base?.items) &&
    conOk(base?.con) &&
    itemsOk(v.items) &&
    conOk(v.con)
  )
}

/**
 * 예산 세우기 (2026-10-07) — 남편 · 공동 · 아내 세 칸 표.
 * 월급 → 공동통장으로 → 저축·투자 → 고정비 → 생활비를 빼 나가 '남는 돈'을 0으로 맞춘다.
 * 지난달 예산을 미리 채워 두고, 칸을 누르면 아래(PC는 오른쪽)에서 항목을 고친다.
 * 예전 단계별 화면(/checkup 예산 모드)은 맨 아래 링크로 남겨 둔다.
 */
export default function Budget() {
  const navigate = useNavigate()
  const location = useLocation()
  const {
    ledgers,
    snapshots,
    categories: allCategories,
    profile,
    memberNo,
    saveLedger,
    addCategory,
    orderCategories,
    refreshCategories,
  } = useLedgerStore()
  // 아이 없는 집엔 아동수당·용돈 수입 항목을 숨긴다
  const categories = useMemo(
    () => visibleCategories(allCategories, profile.childNames),
    [allCategories, profile.childNames],
  )
  useEffect(() => {
    void refreshCategories()
  }, [refreshCategories])

  const navYm = (location.state as { ym?: string } | null)?.ym
  const [entryYm] = useState(() => navYm ?? activeYm(ledgers))
  // 저장 안 하고 나갔거나 새로고침했으면 고치던 표부터 (2027-01-02)
  const [kept, setKept] = useState(() => {
    const d = readDraft<SavedDraft>(DRAFT, savedDraftOk)
    return d?.entryYm === entryYm ? d : null
  })
  const [ym, setYm] = useState(kept?.ym ?? entryYm)
  const latestYm = ledgers.length ? ledgers[ledgers.length - 1].ym : ym
  const maxYm = [shiftYm(latestYm, 1), shiftYm(currentYm(), 1)].sort().at(-1)!

  // '가계부에도 넣기'를 켠 대출은 '대출 상환' 고정비로 미리 채운다 (정산 화면과 같은 규칙)
  const load = (ofYm: string) => {
    const ledger = resolveLedger(ledgers, ofYm)
    const items = addLoanItems(
      ledger.items.map((it) => ({ ...it })),
      loanAmountsRespectingDeletes(
        loanLedgerAmounts(resolveSnapshot(snapshots, ofYm).items, profile.member2Name),
        ledgers,
        ofYm,
      ),
      (m, amount) => ({
        ...emptyItem('fixed', LOAN_CATEGORY, m),
        planned: amount,
        actual: amount,
      }),
    )
    // 잠깐 있던 '받아요'(2026-11-24, 되돌림)로 음수가 저장됐으면 0으로 읽는다
    const c = ledger.contributions ?? NO_CONTRIBUTIONS
    return { items, con: { 1: Math.max(0, c[1]), 2: Math.max(0, c[2]) } }
  }
  // 기준은 고치기 시작할 때 것 그대로 — 저장할 때 그사이 배우자가 고친 칸과 합쳐진다(mergeBudget)
  const [baseline, setBaseline] = useState(() => kept?.baseline ?? load(ym))
  const [items, setItems] = useState<BudgetItem[]>(kept?.items ?? baseline.items)
  const [con, setCon] = useState<Contributions>(kept?.con ?? baseline.con)
  const [sel, setSel] = useState<Sel | null>(null)
  const [saving, setSaving] = useState(false)
  const [savedAt, setSavedAt] = useState<string | null>(null)
  // 예산을 한 번도 안 세운 집 — 처음엔 두 가지만 묻는다 (2026-12-12, components/QuickBudget)
  const [quick, setQuick] = useState(
    () => !kept && !ledgers.some((l) => l.items.length > 0) && baseline.items.length === 0,
  )
  const saveQuick = (next: BudgetItem[], nextCon: Contributions) => {
    if (
      next.some((it) => it.category === QUICK_LIVING) &&
      !allCategories.variable.includes(QUICK_LIVING)
    )
      addCategory('variable', QUICK_LIVING)
    saveLedger({
      ym,
      items: next,
      closed: false,
      settledMembers: [],
      contributions: nextCon,
    })
    setBaseline({ items: next, con: nextCon })
    setItems(next)
    setCon(nextCon)
    setQuick(false)
    setSavedAt(new Date().toISOString())
    window.scrollTo(0, 0)
  }

  const needsLoanCategory = items.some(
    (it) => it.category === LOAN_CATEGORY && it.group === 'fixed',
  )
  useEffect(() => {
    if (needsLoanCategory && !categories.fixed.includes(LOAN_CATEGORY))
      addCategory('fixed', LOAN_CATEGORY)
  }, [needsLoanCategory, categories.fixed, addCategory])

  const filledFromLast = !ledgers.some((l) => l.ym === ym) && ledgers.some((l) => l.ym < ym)
  const dirty =
    JSON.stringify(items) !== JSON.stringify(baseline.items) ||
    con[1] !== baseline.con[1] ||
    con[2] !== baseline.con[2]
  // 고치는 동안 이 탭에 잠깐 둔다. 저장했거나 바꾼 게 없으면 지운다
  useEffect(() => {
    if (!dirty) return clearDraft(DRAFT)
    const now: SavedDraft = { entryYm, ym, baseline, items, con }
    saveDraft(DRAFT, now)
  }, [dirty, entryYm, ym, baseline, items, con])
  /** 이어서 보여 준 걸 버리고 저장돼 있는 예산으로 */
  const dropKept = () => {
    if (!window.confirm('고치던 금액을 지우고 저장된 예산으로 돌아갈까요?')) return
    const next = load(ym)
    setKept(null)
    setBaseline(next)
    setItems(next.items)
    setCon(next.con)
    setSel(null)
  }

  const changeYm = (delta: number) => {
    const ny = shiftYm(ym, delta)
    if (ny > maxYm) return
    if (dirty && !window.confirm('고친 내용을 저장하지 않고 다른 달로 갈까요?')) return
    const next = load(ny)
    setYm(ny)
    setBaseline(next)
    setItems(next.items)
    setCon(next.con)
    setSel(null)
    setSavedAt(null)
  }

  const name = (c: Col) =>
    c === 'j' ? '공동' : c === 1 ? profile.member1Name : profile.member2Name
  const dot = (c: Col) => (c === 'j' ? JOINT_DOT : memberStyle(c, profile).dot)

  const left = totalLeft(items, con)
  const income = totalIncome(items)
  const decided = income - left

  // ── 고치기 ──
  const touch = () => setSavedAt(null)
  const setPlanned = (id: string, v: number) => {
    touch()
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, planned: v } : it)))
  }
  const removeItem = (id: string) => {
    touch()
    setItems((prev) => prev.filter((it) => it.id !== id))
  }
  /** 누구 돈인지 바꾸기 — 남편 → 공동 → 아내 (들어오는 돈도 공동이 있다 — 아동수당 등, 2026-10-27) */
  const moveItem = (id: string) => {
    touch()
    setItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it
        const order: Col[] = [1, 'j', 2]
        const next = order[(order.indexOf(colOf(it)) + 1) % order.length]
        return next === 'j' ? { ...it, shared: true } : { ...it, shared: undefined, member: next }
      }),
    )
  }
  /** 꾹 눌러 끌기 — 고른 칸 안에서 한 칸 위/아래로 (2026-12-18 결영). 저장할 때 이 순서 그대로 */
  const reorderItem = (id: string, dir: -1 | 1) => {
    if (!sel || sel.row === 'con') return
    const { row, col } = sel
    touch()
    setItems((prev) => {
      const visible = cellItems(prev, row, col)
      const i = visible.findIndex((it) => it.id === id)
      const j = i + dir
      if (i < 0 || j < 0 || j >= visible.length) return prev
      const a = prev.findIndex((it) => it.id === visible[i].id)
      const b = prev.findIndex((it) => it.id === visible[j].id)
      const next = [...prev]
      ;[next[a], next[b]] = [next[b], next[a]]
      return next
    })
  }
  /** 다 옮기면 카테고리 순서에도 — 다음 달 새 항목·설정에서도 같은 순서 (정산 화면과 같은 규칙) */
  const reorderDone = () => {
    if (!sel || sel.row === 'con') return
    const cell = cellItems(items, sel.row, sel.col)
    for (const g of rowOf(sel.row).groups) {
      const names = cell.filter((it) => it.group === g).map((it) => it.category)
      if (names.length > 1) orderCategories(g, names)
    }
  }
  /** 칸 안 항목의 카테고리 바꾸기 — 금액·누구 돈인지는 그대로 (2026-12-18 결영) */
  const recategorize = (id: string, group: CategoryGroup, category: string) => {
    touch()
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, group, category } : it)))
  }
  /** 목록에 없는 이름 — 카테고리를 새로 만들고 바꾼다. 다른 그룹에 같은 이름이 있으면 안내 문구를 돌려준다 */
  const recategorizeNew = (id: string, group: CategoryGroup, raw: string): string | null => {
    const name = raw.trim()
    if (!name) return null
    const other = findCategoryGroup(allCategories, name, group)
    if (other) return `'${name}'은(는) 이미 ${GROUP_LABEL[other]}에 있어요`
    if (!allCategories[group].includes(name)) addCategory(group, name)
    recategorize(id, group, name)
    return null
  }
  /**
   * 공동통장 생활비를 항목 없이 총액으로 (2026-12-18 결영 "공동 칸에서 바로 예산 세울 수 있게").
   * 첫 예산 화면(QuickBudget)과 같은 '생활비' 공동 항목 하나에 넣는다.
   */
  const setJointLiving = (v: number) => {
    touch()
    const found = items.find(
      (it) => it.shared && it.group === 'variable' && it.category === QUICK_LIVING,
    )
    if (found) {
      setItems((prev) => prev.map((it) => (it.id === found.id ? { ...it, planned: v } : it)))
      return
    }
    if (v <= 0) return
    if (!allCategories.variable.includes(QUICK_LIVING)) addCategory('variable', QUICK_LIVING)
    const base = emptyItem('variable', QUICK_LIVING, memberNo ?? 1)
    setItems((prev) => [...prev, { ...base, shared: true, planned: v }])
  }
  const ownerOf = (c: Col): 1 | 2 => (c === 'j' ? (memberNo ?? 1) : c)
  const addItem = (group: CategoryGroup, category: string, col: Col) => {
    touch()
    const exists = items.find(
      (it) => it.group === group && it.category === category && colOf(it) === col,
    )
    if (exists) return
    const base = emptyItem(group, category, ownerOf(col))
    setItems((prev) => [...prev, col === 'j' ? { ...base, shared: true } : base])
  }
  /** 남는 돈을 그 칸 저축으로 — 저축 항목이 있으면 첫 번째에 더하고, 없으면 만든다 */
  const sweep = (col: Col) => {
    const amount = leftOf(items, con, col)
    if (amount <= 0) return
    touch()
    const target = cellItems(items, 'save', col).find((it) => it.group === 'saving')
    if (target) {
      setItems((prev) =>
        prev.map((it) => (it.id === target.id ? { ...it, planned: it.planned + amount } : it)),
      )
    } else {
      const cat = categories.saving.includes('적금') ? '적금' : (categories.saving[0] ?? '적금')
      const base = {
        ...emptyItem('saving', cat, ownerOf(col)),
        planned: amount,
      }
      setItems((prev) => [...prev, col === 'j' ? { ...base, shared: true } : base])
    }
    setSel({ row: 'save', col })
  }
  const setConOf = (m: 1 | 2, v: number) => {
    touch()
    setCon((c) => ({ ...c, [m]: v }))
  }

  const save = async () => {
    if (saving) return
    setSaving(true)
    const local = resolveLedger(ledgers, ym)
    const hid = useLedgerStore.getState().householdId
    let server = local
    if (hid) {
      try {
        server = (await db.fetchLedger(hid, ym)) ?? local
      } catch {
        server = local
      }
    }
    const merged = mergeBudget(server.items, baseline.items, items)
    const useCon = con[1] > 0 || con[2] > 0 || server.contributions !== undefined
    saveLedger({
      ym,
      items: merged,
      closed: server.closed,
      settledMembers: server.settledMembers ?? [],
      ...(useCon ? { contributions: con } : {}),
    })
    setBaseline({ items: merged, con })
    setItems(merged)
    setSaving(false)
    setSavedAt(new Date().toISOString())
  }

  const period = periodLabel(ym)

  return (
    <PcShell active="/monthly">
      <div className="flex min-h-screen justify-center bg-frame lg:bg-bg">
        <div className="relative flex min-h-screen w-full max-w-app flex-col bg-bg pb-[calc(7rem+env(safe-area-inset-bottom))] lg:max-w-[960px]">
          {/* 머리 */}
          <div className="flex items-center gap-1 px-3 pt-4">
            <button
              onClick={() => navigate(-1)}
              className="flex h-10 w-10 items-center justify-center rounded-full text-ink active:bg-line"
              aria-label="뒤로"
            >
              <ChevronLeft size={24} />
            </button>
            <div className="flex-1">
              <h1 className="text-[19px] font-extrabold text-ink">{formatMonthKorean(ym)} 예산</h1>
              {period && <p className="text-[12px] text-cap">{period}</p>}
            </div>
            <div className="flex items-center">
              <button
                onClick={() => changeYm(-1)}
                className="flex h-9 w-9 items-center justify-center rounded-full text-sub active:bg-line"
                aria-label="이전 달"
              >
                <ChevronLeft size={18} />
              </button>
              <button
                onClick={() => changeYm(1)}
                disabled={ym >= maxYm}
                className="flex h-9 w-9 items-center justify-center rounded-full text-sub active:bg-line disabled:opacity-25"
                aria-label="다음 달"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>

          {quick ? (
            <QuickBudget
              ym={ym}
              names={[profile.member1Name, profile.member2Name]}
              me={memberNo ?? 1}
              onSave={saveQuick}
              onTable={() => setQuick(false)}
            />
          ) : (
            <>
              <div className="space-y-2.5 px-4 pt-2">
                {savedAt && !dirty && income > 0 && sel === null && (
                  <p className="flex items-center gap-1.5 rounded-btn bg-emerald-50 px-3 py-2 text-[12.5px] font-medium text-emerald-700">
                    <Check size={14} className="shrink-0" />
                    예산을 저장했어요. 저축·고정비는 칸을 눌러 더 나눌 수 있어요.
                  </p>
                )}
                {kept && dirty && ym === kept.ym && (
                  <div className="flex items-center justify-between gap-3 rounded-btn bg-brand/10 py-1 pl-3 pr-1.5">
                    <span className="text-[12.5px] font-medium text-brand">
                      고치던 예산이에요. 아직 저장 전이에요
                    </span>
                    <button
                      onClick={dropKept}
                      className="h-11 shrink-0 px-2 text-[12.5px] font-bold text-brand underline underline-offset-2"
                    >
                      되돌리기
                    </button>
                  </div>
                )}
                {filledFromLast && (
                  <p className="flex items-center gap-1.5 rounded-btn bg-brand/10 px-3 py-2 text-[12.5px] font-medium text-brand">
                    <Copy size={14} className="shrink-0" />
                    지난달 예산을 채워 뒀어요. 바뀐 칸만 고치세요.
                  </p>
                )}

                {/* 아직 정하지 않은 돈 */}
                <div className="rounded-card bg-card p-4 shadow-card lg:flex lg:items-center lg:gap-6">
                  <div className="flex-1">
                    <p className="text-[13px] text-sub">아직 정하지 않은 돈</p>
                    <p
                      className={`tnum text-[28px] font-extrabold tracking-tight ${
                        left < 0 ? 'text-danger' : left === 0 ? 'text-emerald-600' : 'text-brand'
                      }`}
                    >
                      {left === 0 && income > 0
                        ? '0원 · 다 정했어요'
                        : left < 0
                          ? `${short(-left)}원 초과`
                          : `${short(left)}원`}
                    </p>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-bg">
                      <div
                        className="h-full rounded-full bg-brand transition-all"
                        style={{
                          width: `${income > 0 ? Math.max(0, Math.min(100, (decided / income) * 100)) : 0}%`,
                        }}
                      />
                    </div>
                    <p className="mt-1.5 text-[12px] text-cap">
                      {income > 0
                        ? `우리집 들어오는 돈 ${short(income)} 중 ${short(Math.max(0, decided))} 정했어요 · 0원이 되면 계획이 끝나요`
                        : '들어오는 돈(월급) 칸부터 눌러서 채워 주세요'}
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5 lg:grid lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start lg:gap-3 lg:space-y-0">
                  {/* 표 */}
                  <div className="rounded-card bg-card px-2 py-3 shadow-card">
                    <p className="mb-2 flex items-center gap-1 px-1 text-[12px] font-medium text-brand">
                      칸 안의 숫자를 누르면 고칠 수 있어요
                    </p>
                    <table className="w-full table-fixed border-collapse text-[13.5px]">
                      <colgroup>
                        <col className="w-[29%]" />
                        <col />
                        <col />
                        <col />
                      </colgroup>
                      <thead>
                        <tr>
                          <th />
                          {COLS.map((c) => (
                            <th
                              key={String(c)}
                              className="px-1.5 pb-2 text-right text-[12px] font-medium text-cap"
                            >
                              <span
                                className={`mr-1 inline-block h-2 w-2 rounded-full ${dot(c)}`}
                              />
                              {name(c)}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        <Row label="들어오는 돈">
                          {COLS.map((c) => (
                            <Cell
                              key={String(c)}
                              value={cellSum(items, 'income', c)}
                              selected={sel?.row === 'income' && sel.col === c}
                              onClick={() => setSel({ row: 'income', col: c })}
                              label={`${name(c)} 들어오는 돈`}
                              tone={c === 'j' ? 'joint' : undefined}
                            />
                          ))}
                        </Row>
                        <Row label="↳ 공동통장으로" muted>
                          {COLS.map((c) => (
                            <Cell
                              key={String(c)}
                              value={c === 'j' ? con[1] + con[2] : con[c]}
                              sign={c === 'j' ? '+' : '−'}
                              tone={c === 'j' ? 'joint' : 'muted'}
                              selected={sel?.row === 'con'}
                              onClick={() => setSel({ row: 'con', col: c })}
                              label={`${name(c)} 공동통장`}
                            />
                          ))}
                        </Row>
                        {ROWS.filter((r) => r.key !== 'income').map((r) => (
                          <Row key={r.key} label={`− ${r.label}`}>
                            {COLS.map((c) => (
                              <Cell
                                key={String(c)}
                                value={cellSum(items, r.key, c)}
                                selected={sel?.row === r.key && sel.col === c}
                                onClick={() => setSel({ row: r.key, col: c })}
                                label={`${name(c)} ${r.label}`}
                              />
                            ))}
                          </Row>
                        ))}
                        <tr>
                          <td className="border-t-[1.5px] border-ink py-2 pl-1 text-[13.5px] font-bold text-ink">
                            = 남는 돈
                          </td>
                          {COLS.map((c) => {
                            const v = leftOf(items, con, c)
                            return (
                              <td
                                key={String(c)}
                                className={`tnum whitespace-nowrap border-t-[1.5px] border-ink px-1.5 py-2 text-right font-bold max-[359px]:px-0.5 max-[359px]:text-[13.5px] ${
                                  v < 0
                                    ? 'text-danger'
                                    : v === 0
                                      ? 'text-emerald-600'
                                      : 'text-brand'
                                }`}
                              >
                                {v === 0 ? (
                                  <span className="inline-flex items-center gap-0.5">
                                    <Check size={13} />0
                                  </span>
                                ) : (
                                  short(v)
                                )}
                                {v > 0 && (
                                  <button
                                    onClick={() => sweep(c)}
                                    className="mt-0.5 block w-full rounded-md bg-brand/10 px-1 py-0.5 text-[10.5px] font-bold text-brand"
                                  >
                                    저축으로
                                  </button>
                                )}
                              </td>
                            )
                          })}
                        </tr>
                      </tbody>
                    </table>
                    <p className="mt-1 px-1 text-[11.5px] text-cap">
                      누른 칸의 항목은 <span className="lg:hidden">아래</span>
                      <span className="hidden lg:inline">오른쪽</span>에 나와요 · 남는 돈은 자동
                      계산
                    </p>
                  </div>

                  {/* 고른 칸 */}
                  <div className="rounded-card border-[1.5px] border-brand/30 bg-card p-4 shadow-card">
                    {!sel ? (
                      <div className="text-[13px] leading-relaxed text-sub">
                        <p className="text-[14.5px] font-bold text-ink">칸을 눌러 보세요</p>
                        <p className="mt-1">숫자 칸을 누르면 그 칸에 든 항목이 여기에 나와요.</p>
                        <p className="mt-1">
                          같이 쓰는 돈은 항목 이름표를 눌러 &lsquo;공동&rsquo;으로 옮기면
                          공동통장에서 나가요.
                        </p>
                      </div>
                    ) : sel.row === 'con' ? (
                      <ConPanel
                        con={con}
                        need={sharedNeed(items)}
                        names={[profile.member1Name, profile.member2Name]}
                        dots={[dot(1), dot(2)]}
                        onChange={setConOf}
                        onSplit={(mode) => {
                          touch()
                          setCon(splitContributions(items, mode))
                        }}
                      />
                    ) : (
                      <CellPanel
                        key={`${sel.row}-${sel.col}`}
                        row={sel.row}
                        col={sel.col}
                        title={`${name(sel.col)} · ${rowOf(sel.row).label}`}
                        items={cellItems(items, sel.row, sel.col)}
                        categories={categories}
                        ownerName={(it) => name(colOf(it))}
                        ownerDot={(it) => dot(colOf(it))}
                        onAmount={setPlanned}
                        onMove={moveItem}
                        onReorder={reorderItem}
                        onReorderDone={reorderDone}
                        onRemove={removeItem}
                        onAdd={(g, cat) => addItem(g, cat, sel.col)}
                        onRecategorize={recategorize}
                        onRecategorizeNew={recategorizeNew}
                        onLump={
                          sel.row === 'variable' && sel.col === 'j' ? setJointLiving : undefined
                        }
                      />
                    )}
                  </div>
                </div>

                <button
                  onClick={() => navigate('/checkup', { state: { ym, mode: 'budget' } })}
                  className="block w-full py-2 text-center text-[12.5px] text-cap underline-offset-2 active:underline"
                >
                  예전처럼 단계별로 입력하기
                </button>
              </div>

              <div className="fixed bottom-0 left-1/2 z-20 w-full max-w-app -translate-x-1/2 border-t border-line/60 bg-bg/95 px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur lg:left-[calc(50%+110px)] lg:max-w-[960px]">
                <button
                  onClick={save}
                  disabled={saving || (!dirty && !filledFromLast)}
                  className={`h-[52px] w-full rounded-btn text-[16px] font-bold transition-colors disabled:opacity-50 ${
                    left === 0 && income > 0 ? 'bg-brand text-white' : 'bg-brand/10 text-brand'
                  }`}
                >
                  {savedAt && !dirty ? '저장했어요' : saving ? '저장 중…' : '예산으로 저장'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </PcShell>
  )
}

function Row({
  label,
  muted,
  children,
}: {
  label: string
  muted?: boolean
  children: React.ReactNode
}) {
  return (
    <tr>
      <td
        className={`border-t border-bg py-1 pl-1 text-[13px] ${muted ? 'text-sub' : 'font-medium text-ink'}`}
      >
        {label}
      </td>
      {children}
    </tr>
  )
}

function Cell({
  value,
  selected,
  onClick,
  label,
  sign,
  tone,
}: {
  value: number
  selected: boolean
  onClick: () => void
  label: string
  sign?: '+' | '−'
  tone?: 'muted' | 'joint'
}) {
  const color =
    value === 0
      ? 'text-cap/60'
      : tone === 'joint'
        ? 'text-violet-600 font-bold'
        : tone === 'muted'
          ? 'text-sub'
          : 'text-ink font-semibold'
  return (
    <td className="border-t border-bg px-0.5 py-1">
      <button
        onClick={onClick}
        aria-label={`${label} ${formatComma(value)}원`}
        className={`tnum flex w-full items-center justify-end gap-1 rounded-lg border px-1.5 py-2 text-right ${color} ${
          selected
            ? 'border-brand bg-brand/10 ring-2 ring-brand/15'
            : 'border-line bg-white hover:border-brand/50 active:bg-bg'
        }`}
      >
        <span className="truncate">
          {value > 0 && sign ? sign : ''}
          {short(value)}
        </span>
      </button>
    </td>
  )
}

function ConPanel({
  con,
  need,
  names,
  dots,
  onChange,
  onSplit,
}: {
  con: Contributions
  need: number
  names: [string, string]
  dots: [string, string]
  onChange: (m: 1 | 2, v: number) => void
  onSplit: (mode: 'half' | 'income') => void
}) {
  return (
    <div>
      <p className="text-[15px] font-bold text-ink">공동통장으로 보내는 돈</p>
      <p className="mt-0.5 text-[12.5px] text-sub">
        공동통장에서 나갈 돈 {short(need)}원 · 지금 {short(con[1] + con[2])}원 모여요
      </p>
      <div className="mt-3 space-y-2">
        {([1, 2] as const).map((m) => (
          <label key={m} className="flex items-center gap-2 text-[13.5px] text-sub">
            <span className="w-16 shrink-0">
              <span className={`mr-1 inline-block h-2 w-2 rounded-full ${dots[m - 1]}`} />
              {names[m - 1]}
            </span>
            <AmountInput value={con[m]} onChange={(v) => onChange(m, v)} className="flex-1" />
          </label>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        <button
          onClick={() => onSplit('half')}
          className="rounded-full border border-line bg-white px-3 py-1.5 text-[12.5px] font-bold text-sub active:bg-bg"
        >
          나갈 돈 반반
        </button>
        <button
          onClick={() => onSplit('income')}
          className="rounded-full border border-line bg-white px-3 py-1.5 text-[12.5px] font-bold text-sub active:bg-bg"
        >
          월급 비율로
        </button>
      </div>
      {need === 0 && (
        <p className="mt-3 text-[12px] leading-relaxed text-cap">
          아직 공동통장에서 나갈 돈이 없어요. 생활비 줄의 공동 칸을 눌러 쓸 돈을 넣거나, 고정비
          칸에서 항목 옆 이름표를 눌러 &lsquo;공동&rsquo;으로 옮기면 공동통장에서 나가요.
        </p>
      )}
    </div>
  )
}

function CellPanel({
  row,
  col,
  title,
  items,
  categories,
  ownerName,
  ownerDot,
  onAmount,
  onMove,
  onReorder,
  onReorderDone,
  onRemove,
  onAdd,
  onLump,
  onRecategorize,
  onRecategorizeNew,
}: {
  row: RowKey
  col: Col
  title: string
  items: BudgetItem[]
  categories: Record<CategoryGroup, string[]>
  ownerName: (it: BudgetItem) => string
  ownerDot: (it: BudgetItem) => string
  onAmount: (id: string, v: number) => void
  onMove: (id: string) => void
  onReorder: (id: string, dir: -1 | 1) => void
  onReorderDone: () => void
  onRemove: (id: string) => void
  onAdd: (group: CategoryGroup, category: string) => void
  /** 있으면 항목을 고르지 않고 총액부터 바로 넣는다 — 공동 생활비 칸 */
  onLump?: (v: number) => void
  onRecategorize: (id: string, group: CategoryGroup, category: string) => void
  onRecategorizeNew: (id: string, group: CategoryGroup, name: string) => string | null
}) {
  const sum = items.reduce((a, it) => a + it.planned, 0)
  const groups = rowOf(row).groups
  // 총액 한 칸으로 보여 주는 동안(비었거나 '생활비' 하나뿐) — 같은 자리라 치는 도중 칸이 바뀌지 않는다
  const lumpView =
    !!onLump && (items.length === 0 || (items.length === 1 && items[0].category === QUICK_LIVING))
  const [adding, setAdding] = useState(items.length === 0 && !onLump)
  const used = useMemo(() => new Set(items.map((it) => `${it.group}:${it.category}`)), [items])
  const [renaming, setRenaming] = useState<string | null>(null)
  const [newName, setNewName] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)
  const openRename = (id: string) => {
    setRenaming(renaming === id ? null : id)
    setNewName('')
    setNameError(null)
  }
  const { dragging, bind } = useHoldToReorder({
    ids: items.map((it) => it.id),
    onMove: onReorder,
    onDone: onReorderDone,
  })
  const GROUP_NAME: Partial<Record<CategoryGroup, string>> = {
    saving: '저축',
    investment: '투자',
  }
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <p className="text-[15px] font-bold text-ink">{title}</p>
        <p className="tnum text-[15px] font-bold text-ink">{formatComma(sum)}원</p>
      </div>
      {lumpView && onLump && (
        <div className="mt-2">
          <p className="mb-1.5 text-[13px] text-sub">한 달에 공동통장에서 쓸 생활비</p>
          <AmountInput
            value={items[0]?.planned ?? 0}
            onChange={onLump}
            autoFocus
            ariaLabel="공동통장 생활비"
          />
          <p className="mt-1.5 text-[11.5px] text-cap">
            총액만 정해도 돼요. 식비·외식처럼 나누고 싶으면 아래에서 항목을 더하세요.
          </p>
        </div>
      )}
      {!lumpView && items.length > 0 && (
        <div className="mt-2 divide-y divide-bg">
          {items.map((it, i) => (
            <div
              key={it.id}
              {...bind(it.id)}
              data-dragging={dragging === it.id || undefined}
              className={`py-2 transition-shadow ${
                dragging === it.id
                  ? 'relative z-10 -mx-2 rounded-xl bg-white px-2 shadow-[0_6px_20px_rgba(0,0,0,0.14)] ring-2 ring-brand/30'
                  : ''
              }`}
            >
              <div className="mb-1.5 flex items-center gap-1.5">
                {/* 이름을 누르면 카테고리 바꾸기 (2026-12-18 결영) — 꾹 누르면 순서 바꾸기라 버튼이 아니라 span */}
                <span
                  role="button"
                  tabIndex={0}
                  onClick={() => openRename(it.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') openRename(it.id)
                  }}
                  aria-label={`${it.category} 카테고리 바꾸기`}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-1 text-[13.5px] font-medium text-ink"
                >
                  <span className="truncate">{it.category}</span>
                  <ChevronDown
                    size={13}
                    className={`shrink-0 text-cap transition-transform ${renaming === it.id ? 'rotate-180' : ''}`}
                  />
                </span>
                <button
                  onClick={() => onMove(it.id)}
                  className="flex items-center gap-1 rounded-full bg-bg px-2 py-0.5 text-[11.5px] font-bold text-sub active:bg-line"
                  aria-label={`${it.category} 누구 돈인지 바꾸기`}
                >
                  <span className={`inline-block h-1.5 w-1.5 rounded-full ${ownerDot(it)}`} />
                  {ownerName(it)} ⇄
                </button>
                <button
                  onClick={() => onRemove(it.id)}
                  className="flex h-6 w-6 items-center justify-center rounded-full text-cap active:bg-bg"
                  aria-label={`${it.category} 지우기`}
                >
                  <X size={14} />
                </button>
              </div>
              {renaming === it.id && (
                <div className="mb-2 rounded-xl bg-bg p-2">
                  <p className="mb-1.5 text-[11.5px] font-bold text-cap">어떤 항목으로 바꿀까요?</p>
                  {groups.map((g) => (
                    <div key={g} className="flex flex-wrap gap-1.5 [&+&]:mt-1.5">
                      {categories[g]
                        .filter(
                          (cat) =>
                            !(g === it.group && cat === it.category) && !used.has(`${g}:${cat}`),
                        )
                        .map((cat) => (
                          <button
                            key={cat}
                            onClick={() => {
                              onRecategorize(it.id, g, cat)
                              setRenaming(null)
                            }}
                            className="rounded-full border border-line bg-white px-3 py-1.5 text-[12.5px] font-semibold text-sub active:bg-bg"
                          >
                            {groups.length > 1 ? `${GROUP_NAME[g]} · ` : ''}
                            {cat}
                          </button>
                        ))}
                    </div>
                  ))}
                  {/* 목록에 없으면 바로 써서 바꾸기 — 새 카테고리로 저장돼 다음 달에도 고를 수 있다 */}
                  <form
                    className="mt-2 flex gap-1.5"
                    onSubmit={(e) => {
                      e.preventDefault()
                      const name = newName.trim()
                      if (name === it.category) return setRenaming(null)
                      const err = used.has(`${it.group}:${name}`)
                        ? `'${name}'은(는) 이미 이 칸에 있어요`
                        : onRecategorizeNew(it.id, it.group, name)
                      setNameError(err)
                      if (!err && newName.trim()) setRenaming(null)
                    }}
                  >
                    <input
                      value={newName}
                      onChange={(e) => {
                        setNewName(e.target.value)
                        setNameError(null)
                      }}
                      placeholder="직접 쓰기 (예: 관리비)"
                      aria-label={`${it.category} 새 이름`}
                      className="min-w-0 flex-1 rounded-full border border-line bg-white px-3 py-1.5 text-[12.5px] text-ink outline-none placeholder:text-cap focus:border-brand"
                    />
                    <button
                      type="submit"
                      disabled={!newName.trim()}
                      className="shrink-0 rounded-full bg-brand px-3 py-1.5 text-[12.5px] font-bold text-white disabled:opacity-40"
                    >
                      바꾸기
                    </button>
                  </form>
                  {nameError && (
                    <p className="mt-1 text-[11.5px] font-medium text-danger">{nameError}</p>
                  )}
                </div>
              )}
              <AmountInput
                value={it.planned}
                onChange={(v) => onAmount(it.id, v)}
                autoFocus={items.length === 1 && i === 0}
              />
            </div>
          ))}
        </div>
      )}
      {!lumpView && items.length > 1 && (
        <p className="mt-1 text-[11.5px] text-cap">
          {dragging
            ? '위아래로 끌어서 놓으세요'
            : '이름을 누르면 항목을 바꾸고, 꾹 누르면 순서를 바꿔요'}
        </p>
      )}
      {items.length === 0 && !lumpView && (
        <p className="mt-1 text-[12.5px] text-cap">
          {col === 'j' ? '공동통장에서 나갈 항목을 골라 주세요' : '항목을 골라 금액을 넣어 주세요'}
        </p>
      )}
      {adding ? (
        <div className="mt-2 space-y-2">
          {groups.map((g) => (
            <div key={g}>
              {groups.length > 1 && (
                <p className="mb-1 text-[11.5px] font-bold text-cap">{GROUP_NAME[g]}</p>
              )}
              <div className="flex flex-wrap gap-1.5">
                {categories[g]
                  .filter((cat) => !used.has(`${g}:${cat}`))
                  .map((cat) => (
                    <button
                      key={cat}
                      onClick={() => {
                        onAdd(g, cat)
                        setAdding(false)
                      }}
                      className="rounded-full border border-line bg-white px-3 py-1.5 text-[12.5px] font-semibold text-sub active:bg-bg"
                    >
                      + {cat}
                    </button>
                  ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <button onClick={() => setAdding(true)} className="mt-2 text-[13px] font-bold text-brand">
          {lumpView ? '+ 항목별로 나누기' : '+ 항목 추가'}
        </button>
      )}
    </div>
  )
}
