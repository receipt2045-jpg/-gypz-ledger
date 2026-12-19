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
import { deleteConfession } from './db'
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
  push: (xs: AutoLogged[]) => void
  clear: () => void
}>((set) => ({
  items: [],
  push: (xs) => set((s) => ({ items: [...s.items, ...xs] })),
  clear: () => set({ items: [] }),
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

/** 알림으로 적었던 기록의 id들 — 같은 날 같은 금액 결제가 또 와도 '이미 적힘'으로 보지 않게 */
async function autoLoggedIds(hid: string): Promise<Set<string>> {
  const { data } = await supabase
    .from('auto_log_inbox')
    .select('id')
    .eq('household_id', hid)
    .eq('status', 'done')
    .gte('paid_at', new Date(Date.now() - 9 * DAY).toISOString())
    .limit(500)
  return new Set((data ?? []).map((r) => r.id as string))
}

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
    const already = await autoLoggedIds(hid)
    // 손으로 적은 기록하고만 겹치는지 본다 (알림으로 적은 건 서버가 3분 규칙으로 이미 걸렀다)
    const manual = st.confessions.filter((c) => !already.has(c.id))

    const out: AutoLogged[] = []
    todo.forEach((row, i) => {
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
    if (out.length) useAutoLogNotice.getState().push(out)
    return out
  } finally {
    running = false
  }
}
