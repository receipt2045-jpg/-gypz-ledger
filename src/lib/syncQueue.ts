import type {
  AssetSnapshot,
  Categories,
  Confession,
  MonthlyLedger,
  MonthlySpend,
  OccasionEntry,
  Profile,
} from '../types'
import type { CategoryChange } from './categoryChanges'

// ── 저장 실패 재시도 큐 ────────────────────────
// 화면은 낙관적으로 먼저 바뀌므로, 서버 저장이 실패하면 사용자는 성공한 줄 안다.
// 실패분을 여기 담아뒀다가 연결이 돌아오면 다시 보낸다.
// (예전엔 고백만 큐가 있었고 정산·자산은 콘솔 로그로 끝나 조용히 사라졌다)

/**
 * 어느 가계부에서 실패한 저장인지 (2026-12-08 보안 점검 확인 필요 5번).
 * 예전엔 이 표시가 없어서, 같은 기기에서 로그아웃하고 다른 계정으로 들어가면
 * 앞 사람의 못 보낸 기록이 뒷사람 가계부로 보내졌다. 표시가 다르면 보내지 않고 버린다.
 * rejected: 서버가 거절한 저장. 뒤에 선 저장을 막지 않게 건너뛰되, 지우지 않고 남겨 둔다 (2027-01-02)
 */
export type PendingOp = { hid?: string; rejected?: boolean } & (
  | { kind: 'ledger'; key: string; payload: MonthlyLedger }
  | { kind: 'snapshot'; key: string; payload: AssetSnapshot }
  | { kind: 'occasion'; key: string; payload: OccasionEntry }
  | { kind: 'occasionDelete'; key: string; payload: { id: string } }
  // 바뀐 칸만 한 칸씩 (key는 `profile:칸 이름`) — 배우자가 고친 다른 칸을 덮지 않게 (2027-01-02)
  | { kind: 'profile'; key: string; payload: Partial<Profile> }
  // 예전(2026-10-07 전) 큐에 남아 있을 수 있는 '목록 통째' 저장 — 보낼 때 빠진 것만 더한다
  | { kind: 'categories'; key: string; payload: Categories }
  | { kind: 'categoryChange'; key: string; payload: CategoryChange }
  | { kind: 'monthlySpends'; key: string; payload: MonthlySpend[] }
  | { kind: 'aliases'; key: string; payload: Record<string, string> }
  | { kind: 'confession'; key: string; payload: Confession }
  | { kind: 'confessionDelete'; key: string; payload: { id: string } }
)

export const QUEUE_KEY = 'gypz-sync-queue'
const LEGACY_CONFESS_KEY = 'gypz-confess-queue'

/**
 * 큐에 op를 넣는다 (순수 함수 — 테스트 대상).
 * - 같은 key는 최신 것으로 교체한다. 오래된 상태를 나중에 replay 해서
 *   최신 저장을 되돌리는 사고를 막기 위함.
 * - 지우기는 못 보낸 추가·고치기를 버리고 늘 남긴다. 대기 중인 게 '이미 저장된 기록을 고친 것'일 수 있어
 *   상쇄하면 서버에 삭제가 안 갔다 (2027-01-02). 서버에 없는 기록을 지우는 건 아무 일도 안 일어난다.
 */
export function mergeOp(list: PendingOp[], op: PendingOp): PendingOp[] {
  if (op.kind === 'occasionDelete' || op.kind === 'confessionDelete') {
    const addKey = `${op.kind === 'occasionDelete' ? 'occasion' : 'confession'}:${op.payload.id}`
    return [...list.filter((o) => o.key !== addKey && o.key !== op.key), op]
  }
  const idx = list.findIndex((o) => o.key === op.key)
  if (idx === -1) return [...list, op]
  const next = [...list]
  next[idx] = op // 순서는 유지하고 내용만 최신으로
  return next
}

function read(): PendingOp[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY)
    return raw ? (JSON.parse(raw) as PendingOp[]) : []
  } catch {
    return []
  }
}

function write(list: PendingOp[]) {
  if (list.length) localStorage.setItem(QUEUE_KEY, JSON.stringify(list))
  else localStorage.removeItem(QUEUE_KEY)
  notify()
}

function splitProfile(op: PendingOp): PendingOp[] {
  if (op.kind !== 'profile' || op.key !== 'profile') return [op]
  return Object.entries(op.payload).map(([field, value]) => ({
    ...op,
    key: `profile:${field}`,
    payload: { [field]: value },
  }))
}

/** 예전 모양으로 남은 큐를 새 모양으로 옮긴다 (한 번만) */
export function migrateLegacyQueue() {
  // 프로필 통째 저장 → 한 칸씩 (2027-01-02)
  const queued = read()
  if (queued.some((o) => o.key === 'profile')) write(queued.flatMap(splitProfile))
  try {
    const raw = localStorage.getItem(LEGACY_CONFESS_KEY)
    if (!raw) return
    const olds = JSON.parse(raw) as Confession[]
    let list = read()
    for (const c of olds) {
      list = mergeOp(list, { kind: 'confession', key: `confession:${c.id}`, payload: c })
    }
    write(list)
    localStorage.removeItem(LEGACY_CONFESS_KEY)
  } catch {
    /* 손상된 값이면 그냥 버린다 */
  }
}

export function enqueue(op: PendingOp) {
  write(mergeOp(read(), op))
}

/**
 * 같은 key를 바로 보내는 데 성공했으면 큐에 남은 옛 실패분은 버린다 (2026-11-17).
 * 안 버리면 다음에 앱을 열 때 옛 상태를 다시 보내 최신 저장을 되돌린다 — "지운 게 다시 살아나요".
 */
export function dropQueued(key: string) {
  const list = read()
  const next = list.filter((o) => o.key !== key)
  if (next.length !== list.length) write(next)
}

/** 로그아웃·탈퇴·초기화·가계부 옮기기 때 못 보낸 저장을 버린다 — 다음 계정·다른 가계부로 새지 않게 */
export function clearQueue() {
  try {
    localStorage.removeItem(QUEUE_KEY)
    localStorage.removeItem(LEGACY_CONFESS_KEY)
  } catch {
    /* 저장소가 막힌 브라우저 — 지울 것도 없다 */
  }
  notify()
}

/** 연결되면 보낼 저장 건수 (서버가 거절한 건 빼고) */
export function pendingCount(): number {
  return read().filter((o) => !o.rejected).length
}

/** 서버가 거절해서 따로 빼 둔 저장 건수 */
export function rejectedCount(): number {
  return read().filter((o) => o.rejected).length
}

/**
 * 연결 문제(나중에 다시 보내면 되는 것)가 아니라 서버가 내용을 거절한 것인지.
 * 서버까지 갔으면 오류 코드가 온다: 값이 잘못됨(22·23), 권한·칸 없음(42), 서버 규칙(P0001), 요청이 잘못됨(PGRST1·2).
 * 로그인 만료(PGRST3)·서버가 바쁨(53·57 등)·코드 없음(연결 끊김)은 기다렸다 다시 보낸다.
 */
export function isRejected(err: unknown): boolean {
  const code = (err as { code?: unknown } | null)?.code
  return typeof code === 'string' && /^((22|23|42)\w{3}|P0001|PGRST[12]\d\d)$/.test(code)
}

/** 아직 서버에 없는 소비 기록(추가·고치기·지우기)을 읽어 온 목록에 얹는다 */
export function overlayQueued(list: Confession[], householdId: string): Confession[] {
  const out = new Map(list.map((c) => [c.id, c]))
  for (const op of read()) {
    if (op.hid && op.hid !== householdId) continue
    if (op.kind === 'confession') out.set(op.payload.id, op.payload)
    if (op.kind === 'confessionDelete') out.delete(op.payload.id)
  }
  return [...out.values()]
}

// ── 상태 구독 (UI 배너용) ──────────────────────
type Listener = () => void
const listeners = new Set<Listener>()

function notify() {
  for (const l of listeners) l()
}

export function subscribeSync(l: Listener): () => void {
  listeners.add(l)
  return () => listeners.delete(l)
}

/**
 * 큐를 순서대로 다시 보낸다. 연결이 안 되면 거기서 멈추고 나머지는 남겨둔다. 반환값은 남은 건수.
 * 서버가 거절한 저장은 표시만 해 두고 다음 것으로 넘어간다. 하나가 막히면 뒤가 전부 멈췄다 (2027-01-02).
 * 표시해 둔 것도 부를 때마다 맨 뒤에 한 번씩은 다시 보내 본다(서버 쪽이 고쳐졌을 수 있다).
 *
 * 2026-11-19 점검: 보내는 동안에도 앱은 쓸 수 있다. 처음 읽은 목록 복사본으로 큐를 덮어쓰면
 * - 그사이 바로 저장에 성공해 지운 옛 실패분(dropQueued)이 되살아나 최신을 되돌리고
 * - 그사이 새로 실패해 넣은 저장은 사라졌다.
 * 그래서 매번 큐를 다시 읽고, 방금 보낸 것과 내용이 같은 한 건만 지운다.
 */
export async function flushQueue(
  householdId: string,
  send: (op: PendingOp, hid: string) => Promise<void>,
): Promise<number> {
  const tried = new Set<string>()
  for (;;) {
    const list = read()
    const op = list.find((o) => !o.rejected) ?? list.find((o) => !tried.has(o.key))
    if (!op) return pendingCount()
    const sent = JSON.stringify(op)
    // 다른 가계부(앞 계정)에서 실패한 저장은 보내지 않고 버린다.
    // 표시가 없는 옛 저장(이 기능 전)은 지금 가계부로 — 이제 로그아웃 때 큐를 비우니 같은 사람 것이다
    if (op.hid && op.hid !== householdId) {
      const now = read()
      const i = now.findIndex((o) => JSON.stringify(o) === sent)
      if (i !== -1) write([...now.slice(0, i), ...now.slice(i + 1)])
      continue
    }
    try {
      await send(op, householdId)
    } catch (err) {
      if (!isRejected(err)) return pendingCount() // 연결이 아직 안 돌아옴 — 다음 기회에
      console.error('[sync] 서버가 거절한 저장, 따로 빼 둠:', op.kind, err)
      tried.add(op.key)
      write(read().map((o) => (JSON.stringify(o) === sent ? { ...o, rejected: true } : o)))
      continue
    }
    const now = read()
    const i = now.findIndex((o) => JSON.stringify(o) === sent)
    // 보내는 사이 같은 key가 더 새 내용으로 바뀌었으면 그건 남겨 두고 다음 차례에 보낸다
    if (i !== -1) write([...now.slice(0, i), ...now.slice(i + 1)])
  }
}
