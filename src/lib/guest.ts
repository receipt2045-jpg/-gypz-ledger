// ── 로그인 없이 바로 써 보기 (2026-12-12, 결영이네: "로그인 안 해도 쓸 수 있게, 대신 저장은 로그인해야 된다는 안내") ──
// 예시 가계부와 달리 빈 가계부에서 내 기록을 적어 본다. 적은 건 이 기기(localStorage)에만 잠깐 두고,
// 로그인하면 우리집 가계부로 옮길지 묻는다. 구글 로그인은 페이지를 떠났다 돌아오니 메모리에만 두면 사라진다.
import type {
  AppData,
  AssetSnapshot,
  CategoryGroup,
  Confession,
  MonthlyLedger,
  MonthlySpend,
  OccasionEntry,
} from '../types'
import { swapConfession, swapLedger, swapSpend } from './memberSwap'

const DATA_KEY = 'moabuli.guest.v1'
const NOTICE_KEY = 'moabuli.guest.noticeSeen'

export function readGuestData(): AppData | null {
  try {
    const raw = localStorage.getItem(DATA_KEY)
    if (!raw) return null
    const data = JSON.parse(raw) as AppData
    return data && typeof data === 'object' && data.profile ? data : null
  } catch {
    return null
  }
}

export function saveGuestData(data: AppData) {
  try {
    localStorage.setItem(DATA_KEY, JSON.stringify(data))
  } catch {
    // 저장이 막힌 브라우저 — 화면에서는 계속 쓸 수 있고, 새로고침하면 사라질 뿐이다
  }
}

export function clearGuestData() {
  try {
    localStorage.removeItem(DATA_KEY)
  } catch {
    /* 지울 수 없으면 그대로 둔다 */
  }
}

/** 옮길 만한 기록이 몇 건인지 — 소비 기록·정산한 달·자산 기록·비정기 지출 */
export function guestRecordCount(data: AppData | null): number {
  if (!data) return 0
  return (
    (data.confessions?.length ?? 0) +
    data.ledgers.length +
    data.snapshots.filter((s) => s.items.length > 0).length +
    data.occasions.length +
    (data.profile.monthlySpends?.length ?? 0)
  )
}

/** '저장하려면 로그인' 안내를 이번 방문에 이미 보여 줬는지 — 방문할 때마다 한 번 */
export function guestNoticeSeen(): boolean {
  try {
    return sessionStorage.getItem(NOTICE_KEY) === '1'
  } catch {
    return false
  }
}

export function markGuestNoticeSeen() {
  try {
    sessionStorage.setItem(NOTICE_KEY, '1')
  } catch {
    /* 못 적으면 다음 기록 때 한 번 더 보일 뿐이다 */
  }
}

export interface GuestMove {
  confessions: Confession[]
  ledgers: MonthlyLedger[]
  snapshots: AssetSnapshot[]
  occasions: Omit<OccasionEntry, 'id'>[]
  categories: { group: CategoryGroup; name: string }[]
  /** 매달 나가는 돈 (2026-12-22) — 이미 적은 달(doneYm)도 같이 옮겨 두 번 적히지 않는다 */
  monthlySpends: MonthlySpend[]
  /** 우리집이 1일 시작이고 로그인 전에 다른 날로 정해 뒀으면 그 날 */
  monthStartDay?: number
}

/**
 * 로그인 전에 적은 걸 우리집 가계부에 넣을 모양으로 바꾼다.
 * - 로그인 전엔 늘 '나 = 구성원 1'로 적혔다 → 내가 2번이면 1·2를 맞바꾼다.
 * - 자산 주인은 이름 글자로 적혀 있다 → 로그인 전 이름을 우리집 이름으로.
 * - 우리집에 이미 있는 달의 정산·자산은 덮어쓰지 않는다. 소비 기록·비정기 지출은 더한다.
 */
export function guestToHousehold(guest: AppData, home: AppData, myNo: 1 | 2): GuestMove {
  const mine = myNo === 2
  const names: Record<string, string> = {
    [guest.profile.member1Name]: mine ? home.profile.member2Name : home.profile.member1Name,
    [guest.profile.member2Name]: mine ? home.profile.member1Name : home.profile.member2Name,
  }
  const hasLedger = new Set(home.ledgers.map((l) => l.ym))
  const hasSnapshot = new Set(home.snapshots.filter((s) => s.items.length > 0).map((s) => s.ym))
  const categories: GuestMove['categories'] = []
  for (const group of Object.keys(guest.categories) as CategoryGroup[]) {
    for (const name of guest.categories[group] ?? []) {
      if (!(home.categories[group] ?? []).includes(name)) categories.push({ group, name })
    }
  }
  const day = guest.profile.monthStartDay
  return {
    confessions: (guest.confessions ?? []).map((c) => (mine ? swapConfession(c) : c)),
    ledgers: guest.ledgers
      .filter((l) => !hasLedger.has(l.ym))
      .map((l) => (mine ? swapLedger(l) : l)),
    snapshots: guest.snapshots
      .filter((s) => s.items.length > 0 && !hasSnapshot.has(s.ym))
      .map((s) => ({
        ...s,
        items: s.items.map((it) =>
          it.owner && names[it.owner] ? { ...it, owner: names[it.owner] } : it,
        ),
      })),
    occasions: guest.occasions.map(({ id: _id, ...rest }) => rest),
    categories,
    monthlySpends: (guest.profile.monthlySpends ?? []).map((r) => (mine ? swapSpend(r) : r)),
    monthStartDay: day && day !== 1 && (home.profile.monthStartDay ?? 1) === 1 ? day : undefined,
  }
}
