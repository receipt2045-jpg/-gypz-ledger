// ── 적다 만 내용 잠깐 두기 (2027-01-02 점검: 뒤로 밀거나 새로고침하면 적던 게 사라졌다) ──
// 소비 기록·정산·예산에서 저장 전 내용을 이 탭(sessionStorage)에만 둔다. 저장하면 지운다.
// 누구 것인지(가계부·사람·예시·로그인 없이)를 같이 적어 두고, 다르면 읽지 않고 지운다.
import { useLedgerStore } from './store'

const PREFIX = 'moabuli.draft.'
/** 적어 두는 모양이 바뀌면 올린다 — 옛 모양은 읽지 않는다 */
const VERSION = 1

type Who = Pick<
  ReturnType<typeof useLedgerStore.getState>,
  'householdId' | 'memberNo' | 'sample' | 'guest'
>

export function draftOwner(s: Who = useLedgerStore.getState()): string | null {
  if (s.householdId) return `house:${s.householdId}:${s.memberNo ?? 0}`
  if (s.guest) return 'guest'
  if (s.sample) return 'sample'
  return null
}

/** 적다 만 내용 — 없거나, 다른 사람 것이거나, 모양이 안 맞으면 null */
export function readDraft<T>(name: string, ok: (v: Record<string, unknown>) => boolean): T | null {
  const owner = draftOwner()
  if (!owner) return null
  try {
    const raw = JSON.parse(sessionStorage.getItem(PREFIX + name) ?? 'null') as {
      v?: unknown
      owner?: unknown
      data?: unknown
    } | null
    if (!raw) return null
    const { data } = raw
    if (raw.v === VERSION && raw.owner === owner && data && typeof data === 'object')
      if (ok(data as Record<string, unknown>)) return data as T
  } catch {
    /* 깨진 내용 — 아래에서 지운다 */
  }
  clearDraft(name)
  return null
}

export function saveDraft(name: string, data: object) {
  const owner = draftOwner()
  if (!owner) return
  try {
    sessionStorage.setItem(PREFIX + name, JSON.stringify({ v: VERSION, owner, data }))
  } catch {
    /* 저장이 막힌 브라우저 — 예전처럼 화면에만 남는다 */
  }
}

export function clearDraft(name: string) {
  try {
    sessionStorage.removeItem(PREFIX + name)
  } catch {
    /* 못 지워도 그대로 */
  }
}

/** keep이 아닌 사람 것을 모두 지운다 */
function clearOthers(keep: string | null) {
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (!key.startsWith(PREFIX)) continue
      let owner: unknown = null
      try {
        owner = (JSON.parse(sessionStorage.getItem(key) ?? 'null') as { owner?: unknown })?.owner
      } catch {
        /* 깨진 내용도 지운다 */
      }
      if (!keep || owner !== keep) sessionStorage.removeItem(key)
    }
  } catch {
    /* 저장이 막힌 브라우저 */
  }
}

/** 로그아웃하거나 가계부가 바뀌면 적다 만 내용을 지운다 — 앱을 켤 때 한 번 (main.tsx) */
export function watchDrafts(): () => void {
  return useLedgerStore.subscribe((s, prev) => {
    const owner = draftOwner(s)
    if (owner !== draftOwner(prev)) clearOthers(owner)
  })
}

// ── 모양 확인에 쓰는 것 ──
export const isList = (v: unknown): v is Record<string, unknown>[] =>
  Array.isArray(v) && v.every((x) => !!x && typeof x === 'object')
export const isDay = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
export const isYm = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}$/.test(v)
