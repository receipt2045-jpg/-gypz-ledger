// 결제 알림 바로 적기 (2026-12-20 결영 "응 바로 적히게 바꿔줘")
// 단축어가 보낸 결제(auto_log_inbox의 pending)를 앱이 열려 있을 때 바로 가계부에 적는다.
// - 적은 기록의 id = 확인함 건의 id — 나중에 취소 알림이 오면 그 기록을 찾아 지운다
// - 같은 결제를 이미 손으로 적었으면(같은 날·같은 금액) 두 번 적지 않는다
// - 두 사람 폰이 동시에 열려 있어도 한 번만 적게, 먼저 pending→done으로 바꾼 쪽만 적는다
import { create } from 'zustand'
import { supabase } from './supabase'
import { useLedgerStore } from './store'
import { captureToDrafts } from './spendCapture'
import { visibleCategories } from './constants'
import { deleteConfession, fetchConfessions } from './db'
import { fetchAutoLogPending, pendingToCaptureItems, type AutoLogPending } from './autoLog'

export interface AutoLogged {
  id: string
  memberNo: 1 | 2
  label: string
  amount: number
  category: string
}

/** 방금 알림으로 적은 것 — 기록 화면 위에 '알림으로 N건 적었어요'로 보여 준다 */
export const useAutoLogNotice = create<{
  items: AutoLogged[]
  /** 수정 칸이 열린 기록 — 알림의 [수정]으로 들어오면 처음부터 열려 있다 (2026-12-23) */
  editId: string | null
  setEdit: (id: string | null) => void
  push: (xs: AutoLogged[]) => void
  clear: () => void
}>((set) => ({
  items: [],
  editId: null,
  setEdit: (editId) => set({ editId }),
  push: (xs) =>
    set((s) => ({ items: [...s.items, ...xs.filter((x) => !s.items.some((y) => y.id === x.id))] })),
  clear: () => set({ items: [], editId: null }),
}))

const DAY = 86_400_000

/** 확인함에서 내가 먼저 가져간 건만 — 다른 폰이 이미 적었으면 빈 목록 */
async function claim(ids: string[]): Promise<Set<string>> {
  const { data, error } = await supabase
    .from('auto_log_inbox')
    .update({ status: 'done' })
    .in('id', ids)
    .eq('status', 'pending')
    .select('id')
  if (error) throw error
  return new Set((data ?? []).map((r) => r.id as string))
}

/** 적은 뒤에 취소 알림이 온 건 — 기록을 지우고 dismissed로 치운다 */
async function undoCancelled(hid: string): Promise<number> {
  const { data, error } = await supabase
    .from('auto_log_inbox')
    .select('id')
    .eq('household_id', hid)
    .eq('status', 'cancelled')
    .gte('created_at', new Date(Date.now() - 8 * DAY).toISOString())
    .limit(50)
  if (error) throw error
  const ids = (data ?? []).map((r) => r.id as string)
  if (!ids.length) return 0
  const st = useLedgerStore.getState()
  let removed = 0
  for (const id of ids) {
    if (st.confessions.some((c) => c.id === id)) {
      st.removeConfession(id)
      removed++
    } else await deleteConfession(id).catch(() => {}) // 앱에 안 읽어 온 옛 기록이어도 서버에서 지운다
  }
  await supabase.from('auto_log_inbox').update({ status: 'dismissed' }).in('id', ids)
  return removed
}

interface DoneRow {
  id: string
  memberNo: number
  amount: number
  at: number
}

/** 알림으로 적었던 건들 — 같은 날 같은 금액 결제가 또 와도 '손으로 이미 적힘'으로 보지 않게,
 *  그리고 같은 알림이 두 번 들어온 건 한 번만 적게 */
async function autoLoggedRows(hid: string): Promise<DoneRow[]> {
  const { data } = await supabase
    .from('auto_log_inbox')
    .select('id, member_no, amount, paid_at')
    .eq('household_id', hid)
    .eq('status', 'done')
    .gte('paid_at', new Date(Date.now() - 9 * DAY).toISOString())
    .limit(500)
  return (data ?? []).map((r) => ({
    id: r.id as string,
    memberNo: Number(r.member_no),
    amount: Number(r.amount),
    at: new Date(r.paid_at as string).getTime(),
  }))
}

/** 같은 사람·같은 금액이 이 시간 안이면 같은 결제 (서버 auto-log의 DUP_MS와 같게) */
const DUP_MS = 3 * 60 * 1000

let running = false

/** 확인함을 비우며 가계부에 적는다. 적은 건 목록을 돌려준다 */
export async function applyAutoLog(): Promise<AutoLogged[]> {
  const st0 = useLedgerStore.getState()
  const hid = st0.householdId
  if (!hid || !st0.memberNo || running) return []
  running = true
  try {
    await undoCancelled(hid).catch(() => 0)
    const rows: AutoLogPending[] = await fetchAutoLogPending(hid)
    if (!rows.length) return []
    const mine = await claim(rows.map((r) => r.id))
    const todo = rows.filter((r) => mine.has(r.id))
    if (!todo.length) return []

    const items = pendingToCaptureItems(todo)
    const earliest = items.map((it) => it.date).sort()[0]
    if (earliest) {
      const from = new Date(`${earliest}T00:00:00`)
      from.setDate(from.getDate() - 7)
      await st0.loadOlderConfessions(from).catch(() => null)
    }
    const st = useLedgerStore.getState()
    const categories = visibleCategories(st.categories, st.profile.childNames)
    const today = new Date().toLocaleDateString('sv-SE')
    const done = await autoLoggedRows(hid)
    const already = new Set(done.map((r) => r.id))
    // 손으로 적은 기록하고만 겹치는지 본다 (알림으로 적은 건 아래 3분 규칙으로 따로 본다)
    const manual = st.confessions.filter((c) => !already.has(c.id))
    // 같은 알림이 거의 동시에 두 번 오면 서버가 둘 다 받을 수 있다 (2026-12-20 결영 "똑같은 알람이 오면 두개로")
    // 그래서 앞서 알림으로 적은 건과 3분 안·같은 사람·같은 금액이면 한 번만 적는다
    const seen = done.filter((r) => !mine.has(r.id))
    const twin = (row: AutoLogPending) => {
      const t = new Date(row.paidAt).getTime()
      return seen.some(
        (s) =>
          s.memberNo === row.memberNo && s.amount === row.amount && Math.abs(s.at - t) <= DUP_MS,
      )
    }

    const out: AutoLogged[] = []
    const twins: string[] = []
    todo.forEach((row, i) => {
      if (twin(row)) {
        twins.push(row.id)
        return
      }
      seen.push({
        id: row.id,
        memberNo: row.memberNo,
        amount: row.amount,
        at: new Date(row.paidAt).getTime(),
      })
      const r = captureToDrafts([items[i]], categories, st.aliases, manual, today, today)
      const d = r.drafts[0]
      if (!d) return // 이미 손으로 적어 둔 결제
      st.addConfession({
        id: row.id,
        category: d.category,
        kind: d.kind,
        amount: d.amount,
        note: d.note?.trim() || undefined,
        createdAt: row.paidAt,
        memberNo: row.memberNo,
        cardOwner: d.kind === 'variable' || d.kind === 'fixed' ? row.memberNo : undefined,
      })
      out.push({
        id: row.id,
        memberNo: row.memberNo,
        label: row.merchant || d.category,
        amount: d.amount,
        category: d.category,
      })
    })
    // 겹친 건은 치운다 — 나중에 취소 알림이 와도 이 건이 아니라 실제로 적은 건을 찾게
    if (twins.length)
      await supabase.from('auto_log_inbox').update({ status: 'dismissed' }).in('id', twins)
    if (out.length) useAutoLogNotice.getState().push(out)
    return out
  } finally {
    running = false
  }
}

/**
 * '적었어요' 알림을 눌러 들어왔을 때 그 기록을 위에 보여 준다 (2026-12-23).
 * 배우자 폰이 먼저 적었으면 내 화면엔 아직 없을 수 있어 최근 기록을 한 번 더 읽는다.
 */
export async function showAutoLogged(id: string): Promise<boolean> {
  const { householdId: hid } = useLedgerStore.getState()
  const find = () => useLedgerStore.getState().confessions.find((c) => c.id === id)
  if (hid && !find()) {
    const c = (await fetchConfessions(hid, new Date(Date.now() - 9 * DAY)).catch(() => [])).find(
      (x) => x.id === id,
    )
    if (c && !find()) useLedgerStore.setState((s) => ({ confessions: [c, ...s.confessions] }))
  }
  const c = find()
  if (!c) return false
  useAutoLogNotice.getState().push([
    {
      id,
      memberNo: c.memberNo === 2 ? 2 : 1,
      label: c.note || c.category,
      amount: c.amount,
      category: c.category,
    },
  ])
  return true
}
