import { catchUpLoan } from './loan'
import { catchUpSaving } from './saving'
import { renameOwner, repairOwners } from './assetOwner'
import { swapConfession, swapLedger, swapProfile, swapSpend } from './memberSwap'
import { currentYm, setMonthStartDay } from './format'
import { applyCategoryChanges, changesFromSnapshot, type CategoryChange } from './categoryChanges'
import { create } from 'zustand'
import type {
  AppData,
  AssetSnapshot,
  CategoryGroup,
  Confession,
  MonthlyLedger,
  MonthlySpend,
  OccasionEntry,
  Profile,
} from '../types'
import { DEFAULT_CATEGORIES, GIFT_INCOME, SUPPORT_INCOME, findCategoryGroup } from './constants'
import { genId, resolveSnapshot } from './carryover'
import { dueMonths, payDate, recurringId } from './childRecurring'
import { alreadyLogged, dueSpendMonths, markDone, spendRecord } from './monthlySpends'
import { YEAREND_SAVE_KEY } from './yearEndTax'
import { buildSeed, sampleConfessions } from '../seed'
import { readGuestData, readGuestMe, saveGuestData, saveGuestSide } from './guest'
import * as db from './db'
import {
  clearQueue,
  dropQueued,
  enqueue,
  flushQueue,
  isRejected,
  migrateLegacyQueue,
  overlayQueued,
  pendingCount,
  rejectedCount,
  type PendingOp,
} from './syncQueue'

/** op 하나를 실제로 서버에 보낸다 */
async function sendOp(op: PendingOp, hid: string): Promise<void> {
  switch (op.kind) {
    case 'ledger':
      return db.pushLedger(hid, op.payload)
    case 'snapshot':
      return db.pushSnapshot(hid, op.payload)
    case 'occasion':
      return db.pushOccasion(hid, op.payload)
    case 'occasionDelete':
      return db.deleteOccasion(op.payload.id)
    case 'profile': {
      // 색을 비운 것처럼 값이 없는 칸은 큐에 담길 때 사라진다 — key로 어느 칸인지 되살린다
      const field = op.key.slice('profile:'.length) as keyof Profile
      return db.pushProfile(hid, { [field]: op.payload[field] })
    }
    case 'categories':
      await db.changeCategories(hid, changesFromSnapshot(op.payload))
      return
    case 'categoryChange':
      await db.changeCategories(hid, [op.payload])
      return
    case 'aliases':
      return db.pushAliases(hid, op.payload)
    case 'monthlySpends':
      await db.pushMonthlySpends(hid, op.payload)
      // 앱을 열 때 읽은 서버 목록은 이 저장 전 것이라 화면도 맞춘다
      useLedgerStore.setState((s) => ({
        profile: { ...s.profile, monthlySpends: op.payload },
      }))
      return
    case 'confession':
      return db.insertConfession(hid, op.payload)
    case 'confessionDelete':
      return db.deleteConfession(op.payload.id)
  }
}

const syncCounts = () => ({ pendingSync: pendingCount(), rejectedSync: rejectedCount() })

/**
 * 저장 실패 처리 — 콘솔에만 남기지 않고 큐에 넣어 나중에 재전송한다.
 * 화면은 이미 낙관적으로 바뀐 상태라, 큐가 없으면 사용자는 저장된 줄 알고 앱을 닫는다.
 */
function onSaveFailed(op: PendingOp) {
  return (err: unknown) => {
    console.error('[sync] 저장 실패, 재시도 큐에 넣음:', op.kind, err)
    // 어느 가계부의 저장인지 같이 적는다 — 다른 계정으로 바뀌면 보내지 않게 (보안 점검 5번, 2026-12-08)
    const hid = useLedgerStore.getState().householdId
    enqueue({ ...op, ...(hid ? { hid } : {}), ...(isRejected(err) ? { rejected: true } : {}) })
    useLedgerStore.setState(syncCounts())
  }
}

/**
 * 달 통째·프로필처럼 '그때 상태 전체'를 덮어쓰는 저장 (2026-11-17).
 * 같은 key는 마지막에 보낸 것만 의미가 있다:
 * - 성공하면 큐에 남은 옛 실패분을 버린다(나중에 다시 보내 최신을 되돌리지 않게)
 * - 더 새 저장이 이미 나간 뒤 옛 저장이 실패하면 큐에 넣지 않는다
 * 소비 기록·경조사도 한 건 안에서는 같다 (2027-01-02: 고친 금액이 옛 금액으로 돌아가고 지운 게 되살아났다).
 * keys는 같은 것을 가리키는 큐 key들 — 추가·고치기와 지우기를 한 묶음으로 센다.
 */
const lastPush = new Map<string, number>()
let pushSeq = 0
function pushLatest(op: PendingOp, run: () => Promise<void>, keys: string[] = [op.key]) {
  const n = ++pushSeq
  lastPush.set(keys[0], n)
  run()
    .then(() => {
      if (lastPush.get(keys[0]) !== n) return
      keys.forEach(dropQueued)
      useLedgerStore.setState(syncCounts())
    })
    .catch((err) => {
      if (lastPush.get(keys[0]) !== n) return
      onSaveFailed(op)(err)
    })
}

const recordKeys = (kind: 'confession' | 'occasion', id: string) => [
  `${kind}:${id}`,
  `${kind}Delete:${id}`,
]

/**
 * 프로필 저장 — 바뀐 칸만 보낸다 (2027-01-02). 통째로 보내면 배우자가 방금 고친 다른 칸이 옛 값으로 돌아갔다.
 * 실패하면 칸마다 따로 큐에 넣는다. 그 사이 더 새로 고친 칸은 빼고.
 */
function saveProfile(hid: string, prev: Profile, next: Profile) {
  const fields = (Object.keys(next) as (keyof Profile)[]).filter(
    (f) => JSON.stringify(prev[f]) !== JSON.stringify(next[f]),
  )
  if (!fields.length) return
  const n = ++pushSeq
  const key = (f: keyof Profile) => `profile:${f}`
  const latest = () => fields.filter((f) => lastPush.get(key(f)) === n)
  for (const f of fields) lastPush.set(key(f), n)
  db.pushProfile(hid, Object.fromEntries(fields.map((f) => [f, next[f]])))
    .then(() => {
      latest().forEach((f) => dropQueued(key(f)))
      useLedgerStore.setState(syncCounts())
    })
    .catch((err) => {
      for (const f of latest())
        onSaveFailed({ kind: 'profile', key: key(f), payload: { [f]: next[f] } })(err)
    })
}

/**
 * 카테고리 추가·삭제 저장 — 목록 통째가 아니라 이 변경만 서버 최신 목록에 얹는다.
 * 저장된 합친 목록(배우자가 그 사이 추가한 것 포함)으로 화면도 맞춘다.
 */
function saveCategoryChange(hid: string | null, change: CategoryChange) {
  if (!hid) return
  const op: PendingOp = {
    kind: 'categoryChange',
    key:
      change.action === 'order'
        ? `categoryChange:order:${change.group}`
        : `categoryChange:${change.action}:${change.group}:${change.name}`,
    payload: change,
  }
  db.changeCategories(hid, [change])
    .then((merged) => {
      // 같은 이름을 넣고 뺀 옛 실패분이 나중에 나가 방금 것을 되돌리지 않게
      if (change.action === 'order') dropQueued(op.key)
      else
        for (const action of ['add', 'remove'])
          dropQueued(`categoryChange:${action}:${change.group}:${change.name}`)
      useLedgerStore.setState(syncCounts())
      if (useLedgerStore.getState().householdId === hid)
        useLedgerStore.setState({ categories: merged })
    })
    .catch(onSaveFailed(op))
}

/**
 * 매달 나가는 돈 저장 — 서버 최신 목록에 이 변경만 얹는다. 연달아 바꿔도 순서대로 보낸다.
 * 실패하면 지금 화면의 목록을 큐에 넣어 나중에 보낸다.
 */
let spendChain: Promise<void> = Promise.resolve()
let spendSeq = 0
function saveMonthlySpends(hid: string, change: (list: MonthlySpend[]) => MonthlySpend[]) {
  const n = ++spendSeq
  const mine = () => useLedgerStore.getState().householdId === hid
  spendChain = spendChain.then(async () => {
    if (!mine()) return
    try {
      const merged = change(await db.fetchMonthlySpends(hid))
      await db.pushMonthlySpends(hid, merged)
      dropQueued('monthlySpends')
      if (n === spendSeq && mine())
        useLedgerStore.setState((s) => ({
          profile: { ...s.profile, monthlySpends: merged },
          ...syncCounts(),
        }))
    } catch (err) {
      if (!mine()) return
      const payload = useLedgerStore.getState().profile.monthlySpends ?? []
      onSaveFailed({ kind: 'monthlySpends', key: 'monthlySpends', payload })(err)
    }
  })
}

/**
 * 전체 초기화·가져오기 실패용. 이 둘은 큐에 넣지 않는다 —
 * 나중에 replay 하면 그사이 쌓인 최신 데이터를 지워버릴 수 있기 때문.
 * 대신 사용자에게 바로 알린다.
 */
function reportSyncError(err: unknown) {
  console.error('[sync] Supabase 저장 실패:', err)
  useLedgerStore.setState({ syncFailed: true })
}

/** 큐를 비우고 남은 건수를 스토어에 반영 */
export async function flushPendingSync(): Promise<void> {
  const hid = useLedgerStore.getState().householdId
  if (!hid) return
  await flushQueue(hid, sendOp)
  useLedgerStore.setState(syncCounts())
}

const EMPTY: AppData = {
  profile: {
    member1Name: '남편',
    member2Name: '아내',
    childNames: [],
    targetNetWorth: 1_000_000_000,
    startYear: new Date().getFullYear(),
  },
  ledgers: [],
  snapshots: [],
  occasions: [],
  categories: {
    income: [...DEFAULT_CATEGORIES.income],
    saving: [...DEFAULT_CATEGORIES.saving],
    investment: [...DEFAULT_CATEGORIES.investment],
    fixed: [...DEFAULT_CATEGORIES.fixed],
    variable: [...DEFAULT_CATEGORIES.variable],
  },
}

interface LedgerState extends AppData {
  // 온라인 상태
  status: 'idle' | 'loading' | 'ready' | 'error'
  householdId: string | null
  memberNo: 1 | 2 | null // 로그인한 사용자가 구성원 1(남편)인지 2(아내)인지
  inviteCode: string | null
  sample: boolean // 샘플 둘러보기 모드 (householdId가 없어 DB 저장은 자동으로 건너뜀)
  /** 로그인 없이 바로 써 보기 — 빈 가계부, 적은 건 이 기기에만 (lib/guest) */
  guest: boolean
  confessions: Confession[] // 일일 고백 로그 (최근 62일, 정산과 독립)
  /** 서버에서 읽어 온 소비 기록이 언제부터인지 (ISO) — 그 앞은 loadOlderConfessions로 */
  confessionsFrom: string | null
  /** until까지 앞선 소비 기록을 더 읽어 온다 (지난달 보기·지난 기록 더 보기). 새로 읽은 건수, 못 읽었으면 null */
  loadOlderConfessions: (until: Date) => Promise<number | null>
  /** 지난 소비 기록을 읽는 중인 건수 */
  olderLoading: number
  /** 지난 소비 기록을 마지막에 못 읽었나 (useConfessionsSince가 '다시 불러오기'를 띄운다) */
  olderFailed: boolean
  pendingSync: number // 아직 서버에 못 보낸 저장 건수 (연결되면 자동 재전송)
  rejectedSync: number // 서버가 거절해 따로 빼 둔 저장 건수 (지우지 않고 이 기기에 둔다)
  syncFailed: boolean // 재시도할 수 없는 저장 실패 (전체 초기화·가져오기)
  init: (membership: db.Membership) => Promise<void>
  loadSample: () => void
  /** 로그인 없이 쓰기 — 이 기기에 적어 둔 게 있으면 이어서, 없으면 빈 가계부 */
  loadGuest: () => void
  clear: () => void
  // 일일 고백: 로컬 즉시 반영 → 백그라운드 전송(실패 시 큐)
  // createdAt을 넘기면 지난 날짜로도 적을 수 있다 (며칠 밀린 기록 몰아 적기)
  // memberNo를 넘기면 그 사람 지출로 적힌다 — 한 사람이 부부 지출을 몰아서 적는 집이 많다.
  // 안 넘기면 지금까지처럼 내 지출.
  addConfession: (
    c: Omit<Confession, 'id' | 'createdAt' | 'memberNo'> & {
      /** 정해진 id로 적을 때(매달 자동 기록) — 없으면 새로 만든다 */
      id?: string
      createdAt?: string
      memberNo?: 1 | 2
    },
  ) => Confession
  removeConfession: (id: string) => void
  updateConfession: (
    id: string,
    patch: Partial<
      Pick<
        Confession,
        | 'amount'
        | 'category'
        | 'kind'
        | 'note'
        | 'createdAt'
        | 'memberNo'
        | 'shared'
        | 'cardOwner'
        | 'cash'
        | 'gift'
        | 'childKeep'
      >
    >,
  ) => void
  // 줄글 고백 학습 별칭 (단어 → 카테고리)
  aliases: Record<string, string>
  learnAliases: (patch: Record<string, string>) => void
  // 프로필
  updateProfile: (patch: Partial<Profile>) => void
  /** 구성원 1·2 자리 바꾸기 — 기록이 이름을 따라간다(lib/memberSwap). 실패하면 아무것도 안 바뀐다 */
  swapMembers: () => Promise<void>
  // 월간 가계부
  saveLedger: (ledger: MonthlyLedger) => void
  // 자산 스냅샷
  saveSnapshot: (snapshot: AssetSnapshot) => void
  // 한 달 통째로 지우기 (가계부 + 자산) — 잘못 만들어진 달을 앱에서 치울 수 있게
  removeMonth: (ym: string) => void
  // 경조사/연간비
  addOccasion: (entry: Omit<OccasionEntry, 'id'>) => void
  removeOccasion: (id: string) => void
  /** 비정기 지출 고치기 (2026-11-25 — 표에서 줄을 눌러 고친다) */
  updateOccasion: (id: string, patch: Partial<Omit<OccasionEntry, 'id'>>) => void
  // 카테고리 관리
  /** 'added' | 'exists'(같은 칸에 이미 있음) | 다른 칸 이름(그 칸에 이미 있음) */
  addCategory: (group: CategoryGroup, name: string) => 'added' | 'exists' | CategoryGroup
  removeCategory: (group: CategoryGroup, name: string) => void
  /** 예산·정산에서 바꾼 항목 순서를 카테고리 순서에도 — 다음 달·설정에서도 같은 순서 */
  orderCategories: (group: CategoryGroup, names: string[]) => void
  /** 지난 갚는 날만큼 대출을 줄여 이번 달 자산에 저장한다 (앱을 열 때) */
  applyLoanSchedule: () => void
  /** 예전 이름('남편'·'아내')으로 남은 자산 주인을 지금 이름으로 — lib/assetOwner */
  repairAssetOwners: () => void
  /** 이미 쓰는 집에도 새 기본 수입 항목(아동수당·지원금, 용돈·선물)을 한 번만 넣는다 (2026-10-27) */
  ensureIncomeCategories: () => void
  /** 아이 앞으로 매달 들어오는 돈 — 들어오는 날이 지난 달을 자동으로 적는다 (2026-10-27) */
  runChildRecurring: (now?: Date) => void
  /** 매달 나가는 돈·할부 목록 바꾸기 (lib/monthlySpends의 putSpend·dropSpend) */
  changeMonthlySpends: (change: (list: MonthlySpend[]) => MonthlySpend[]) => void
  /** 날짜가 지난 매달 나가는 돈을 소비 기록에 적는다 (앱을 열 때·새로 정했을 때) */
  runMonthlySpends: (now?: Date) => void
  /** 서버 최신 카테고리로 맞춘다 — 배우자·다른 기기에서 추가한 것까지 고를 때 보이게 */
  refreshCategories: () => Promise<void>
  // 데이터 관리
  resetData: () => void
  importData: (data: AppData) => void
  exportData: () => AppData
}

export const useLedgerStore = create<LedgerState>()((set, get) => ({
  ...EMPTY,
  status: 'idle',
  householdId: null,
  memberNo: null,
  inviteCode: null,
  sample: false,
  guest: false,
  confessions: [],
  confessionsFrom: null,
  olderLoading: 0,
  olderFailed: false,
  aliases: {},
  pendingSync: 0,
  rejectedSync: 0,
  syncFailed: false,

  init: async ({ householdId, memberNo }) => {
    set((s) => ({
      status: 'loading',
      householdId,
      memberNo,
      sample: false,
      guest: false,
      // 둘러보기·다른 가계부의 기록이 우리집 목록에 섞이지 않게
      ...(s.householdId === householdId ? {} : { confessions: [], confessionsFrom: null }),
    }))
    try {
      const { inviteCode, ...data } = await db.fetchHouseholdData(householdId)
      set({ ...data, inviteCode, status: 'ready' })
    } catch (err) {
      console.error('[sync] 데이터 로드 실패:', err)
      set({ status: 'error' })
      return
    }
    // 소비 기록을 읽는 1~2초 사이에도 적고 고치고 지울 수 있다 — 그사이 바뀐 것을 기억해 뒀다가
    // 읽어 온 목록에 얹는다 (2027-01-02: 켜자마자 적은 기록이 화면에서 사라졌다)
    const before = new Map(get().confessions.map((c) => [c.id, c]))
    const removed = new Set<string>()
    const stopWatch = useLedgerStore.subscribe((st, prev) => {
      if (st.confessions === prev.confessions) return
      const ids = new Set(st.confessions.map((c) => c.id))
      for (const c of prev.confessions) if (!ids.has(c.id)) removed.add(c.id)
    })
    // 못 보낸 저장분 재전송 → 최근 고백 로그 로드 (실패해도 앱 사용엔 지장 없음)
    migrateLegacyQueue()
    await flushPendingSync()
    // 대출 정보가 있는 부채 — 지난 갚는 날만큼 원금을 줄인다 (2026-10-07)
    get().applyLoanSchedule()
    get().repairAssetOwners()
    get().ensureIncomeCategories()
    try {
      const since = db.confessionWindowStart()
      const loaded = await db.fetchConfessions(householdId, since)
      if (get().householdId !== householdId) return // 그사이 로그아웃했다
      set((s) => {
        const list = new Map(overlayQueued(loaded, householdId).map((c) => [c.id, c]))
        for (const id of removed) list.delete(id)
        for (const c of s.confessions) if (before.get(c.id) !== c) list.set(c.id, c)
        return {
          confessions: [...list.values()].sort(
            (a, b) => +new Date(b.createdAt) - +new Date(a.createdAt),
          ),
          confessionsFrom: since.toISOString(),
        }
      })
    } catch (err) {
      console.error('[sync] 고백 로그 동기화 실패:', err)
      // 경계를 내일로 둔다. 아무것도 못 읽었다는 뜻이라, 기록이 필요한 화면이 오늘 것부터 다시 읽는다
      const tomorrow = new Date(Date.now() + 86_400_000).toISOString()
      if (get().householdId === householdId && !get().confessionsFrom)
        set({ confessionsFrom: tomorrow })
    } finally {
      stopWatch()
    }
    get().runChildRecurring()
    get().runMonthlySpends()
  },

  // 샘플 둘러보기: 시드(예시) 데이터를 로컬에서만 보여줌.
  // householdId가 null이므로 아래 액션들의 DB 저장은 모두 건너뛰어짐.
  loadSample: () =>
    set({
      ...buildSeed(),
      status: 'ready',
      householdId: null,
      memberNo: 1,
      inviteCode: null,
      sample: true,
      guest: false,
      confessions: sampleConfessions(),
      confessionsFrom: null,
      aliases: {},
    }),

  // householdId가 null이라 DB 저장은 건너뛰고, 아래 subscribe가 이 기기에 적어 둔다
  loadGuest: () => {
    const saved = readGuestData()
    set({
      ...EMPTY,
      ...(saved
        ? {
            profile: saved.profile,
            ledgers: saved.ledgers,
            snapshots: saved.snapshots,
            occasions: saved.occasions,
            categories: saved.categories,
          }
        : {}),
      status: 'ready',
      householdId: null,
      memberNo: readGuestMe() ?? 1,
      inviteCode: null,
      sample: false,
      guest: true,
      confessions: saved?.confessions ?? [],
      confessionsFrom: null,
      aliases: saved?.aliases ?? {},
    })
    get().runMonthlySpends()
  },

  clear: () =>
    set({
      ...EMPTY,
      status: 'idle',
      householdId: null,
      memberNo: null,
      inviteCode: null,
      sample: false,
      guest: false,
      confessions: [],
      confessionsFrom: null,
      aliases: {},
      pendingSync: 0,
      rejectedSync: 0,
      syncFailed: false,
    }),

  loadOlderConfessions: async (until) => {
    const { householdId, confessionsFrom } = get()
    if (!householdId || !confessionsFrom) return null
    const from = new Date(confessionsFrom)
    if (until >= from) return 0
    // 같은 기간을 두 번 읽지 않게 먼저 경계를 옮긴다 (실패하면 되돌린다)
    set((s) => ({
      confessionsFrom: until.toISOString(),
      olderLoading: s.olderLoading + 1,
      olderFailed: false,
    }))
    try {
      const older = await db.fetchConfessionsBetween(householdId, until, from)
      if (get().householdId !== householdId) return null // 그사이 로그아웃했다
      let added = 0
      set((s) => {
        const have = new Set(s.confessions.map((c) => c.id))
        const fresh = older.filter((c) => !have.has(c.id))
        added = fresh.length
        return { confessions: [...s.confessions, ...fresh] }
      })
      return added
    } catch (err) {
      console.error('[sync] 지난 소비 기록 읽기 실패:', err)
      // 겹쳐 읽던 다른 요청이 먼저 실패했으면 그 경계가 더 뒤다 — 더 뒤쪽으로 되돌려야 빈 구간이 안 생긴다
      if (get().householdId === householdId)
        set((s) => ({
          confessionsFrom:
            s.confessionsFrom && s.confessionsFrom > confessionsFrom
              ? s.confessionsFrom
              : confessionsFrom,
          olderFailed: true,
        }))
      return null
    } finally {
      set((s) => ({ olderLoading: Math.max(0, s.olderLoading - 1) }))
    }
  },

  learnAliases: (patch) => {
    const merged = { ...get().aliases, ...patch }
    set({ aliases: merged })
    const hid = get().householdId
    if (hid) {
      const op: PendingOp = { kind: 'aliases', key: 'aliases', payload: merged }
      pushLatest(op, () => db.pushAliases(hid, merged))
    }
  },

  addConfession: (c) => {
    const s = get()
    const full: Confession = {
      ...c,
      id: c.id ?? genId(),
      memberNo: c.memberNo ?? s.memberNo ?? 1,
      createdAt: c.createdAt ?? new Date().toISOString(),
    }
    // 1) 로컬 즉시 반영 (반응 0.3초 규칙 — 네트워크를 기다리지 않는다)
    set({ confessions: [full, ...s.confessions] })
    // 2) 백그라운드 전송, 실패 시 오프라인 큐
    //    내 구성원 번호를 모르면 서버가 거부하므로(작성자 위조 방지 정책) 보내지 않는다
    const hid = s.householdId
    if (hid && s.memberNo) {
      const op: PendingOp = { kind: 'confession', key: `confession:${full.id}`, payload: full }
      pushLatest(op, () => db.insertConfession(hid, full), recordKeys('confession', full.id))
    }
    return full
  },

  updateConfession: (id, patch) => {
    const s = get()
    const target = s.confessions.find((c) => c.id === id)
    if (!target) return
    // 제보 4건: "잘못 썼을 때 지우고 다시 쓰는 게 번거로워요" — 금액·항목·메모, 날짜(2026-10-21 의견)까지 고친다
    // 누가 썼는지·어떻게 냈는지도 (2026-10-27 의견: "공동 생활비인데 아내로 눌러서 썼어요")
    const next: Confession = { ...target, ...patch }
    set({ confessions: s.confessions.map((c) => (c.id === id ? next : c)) })
    const hid = s.householdId
    if (hid && s.memberNo) {
      const op: PendingOp = { kind: 'confession', key: `confession:${id}`, payload: next }
      pushLatest(op, () => db.insertConfession(hid, next), recordKeys('confession', id))
    }
  },

  removeConfession: (id) => {
    const s = get()
    const target = s.confessions.find((c) => c.id === id)
    // 배우자 몫도 지운다 — 대신 적어줄 수 있으면 대신 고칠 수도 있어야 한다.
    // 서버도 같은 가구인지만 본다(supabase/confession-for-spouse.sql).
    if (!target) return
    set({ confessions: s.confessions.filter((c) => c.id !== id) })
    if (s.householdId) {
      const op: PendingOp = {
        kind: 'confessionDelete',
        key: `confessionDelete:${id}`,
        payload: { id },
      }
      pushLatest(op, () => db.deleteConfession(id), recordKeys('confession', id))
    }
  },

  updateProfile: (patch) => {
    const prev = get().profile
    const profile = { ...prev, ...patch }
    set({ profile })
    // 이름을 바꾸면 그 이름으로 저장된 자산 주인도 같이 (2026-10-07 제보: 바꾼 뒤 자산이 '0개'로 보임).
    // 이름표 서로 바꾸기(1↔2)는 사람이 그대로라 주인을 건드리지 않는다.
    const swapped =
      profile.member1Name === prev.member2Name && profile.member2Name === prev.member1Name
    if (!swapped) {
      const renames: [string, string][] = [
        [prev.member1Name, profile.member1Name],
        [prev.member2Name, profile.member2Name],
      ]
      for (const sn of get().snapshots) {
        let items = sn.items
        for (const [from, to] of renames) items = renameOwner(items, from, to) ?? items
        if (items !== sn.items) get().saveSnapshot({ ...sn, items })
      }
    }
    const hid = get().householdId
    if (hid) saveProfile(hid, prev, profile)
  },

  swapMembers: async () => {
    const hid = get().householdId
    // 못 보낸 기록은 옛 번호라, 자리를 바꾼 뒤에 나가면 그 기록만 거꾸로 남는다 — 먼저 보낸다
    await flushPendingSync()
    if (hid && pendingCount()) throw new Error('아직 못 보낸 기록이 있어요')
    // 소비 기록은 서버에 62일 밖까지 있다 — 그것부터 바꾸고, 실패하면 멈춘다(반만 바뀌지 않게)
    if (hid) await db.swapConfessionMembers(hid)
    const s = get()
    const profile = swapProfile(s.profile)
    set({ profile, confessions: s.confessions.map(swapConfession) })
    if (hid) {
      saveProfile(hid, s.profile, profile)
      if (profile.monthlySpends?.length) saveMonthlySpends(hid, (list) => list.map(swapSpend))
    }
    for (const l of s.ledgers) get().saveLedger(swapLedger(l))
  },

  saveLedger: (input) => {
    // 정산 화면처럼 공동통장 금액을 모르는 곳에서 저장해도 그 달 금액은 지킨다 (2026-10-07)
    const prev = get().ledgers.find((l) => l.ym === input.ym)
    const ledger =
      input.contributions === undefined && prev?.contributions
        ? { ...input, contributions: prev.contributions }
        : input
    set((s) => {
      const rest = s.ledgers.filter((l) => l.ym !== ledger.ym)
      return { ledgers: [...rest, ledger].sort((a, b) => (a.ym < b.ym ? -1 : 1)) }
    })
    const hid = get().householdId
    if (hid) {
      const op: PendingOp = { kind: 'ledger', key: `ledger:${ledger.ym}`, payload: ledger }
      pushLatest(op, () => db.pushLedger(hid, ledger))
    }
  },

  saveSnapshot: (snapshot) => {
    set((s) => {
      const rest = s.snapshots.filter((sn) => sn.ym !== snapshot.ym)
      return { snapshots: [...rest, snapshot].sort((a, b) => (a.ym < b.ym ? -1 : 1)) }
    })
    const hid = get().householdId
    if (hid) {
      const op: PendingOp = { kind: 'snapshot', key: `snapshot:${snapshot.ym}`, payload: snapshot }
      pushLatest(op, () => db.pushSnapshot(hid, snapshot))
    }
  },

  removeMonth: (ym) => {
    set((s) => ({
      ledgers: s.ledgers.filter((l) => l.ym !== ym),
      snapshots: s.snapshots.filter((sn) => sn.ym !== ym),
    }))
    const hid = get().householdId
    // 못 보낸 이 달 저장분이 나중에 다시 나가 지운 달을 되살리지 않게 (2026-11-19 점검)
    for (const key of [`ledger:${ym}`, `snapshot:${ym}`]) {
      dropQueued(key)
      lastPush.set(key, ++pushSeq) // 보내는 중이던 옛 저장이 실패해도 큐에 다시 안 넣는다
    }
    set(syncCounts())
    if (hid) db.deleteMonth(hid, ym).catch(reportSyncError)
  },

  addOccasion: (entry) => {
    const full: OccasionEntry = { ...entry, id: genId() }
    set((s) => ({
      occasions: [...s.occasions, full].sort((a, b) => (a.date < b.date ? 1 : -1)),
    }))
    const hid = get().householdId
    if (hid) {
      const op: PendingOp = { kind: 'occasion', key: `occasion:${full.id}`, payload: full }
      pushLatest(op, () => db.pushOccasion(hid, full), recordKeys('occasion', full.id))
    }
  },

  updateOccasion: (id, patch) => {
    const cur = get().occasions.find((o) => o.id === id)
    if (!cur) return
    const full: OccasionEntry = { ...cur, ...patch, id }
    set((s) => ({
      occasions: s.occasions
        .map((o) => (o.id === id ? full : o))
        .sort((a, b) => (a.date < b.date ? 1 : -1)),
    }))
    const hid = get().householdId
    if (hid) {
      const op: PendingOp = { kind: 'occasion', key: `occasion:${id}`, payload: full }
      pushLatest(op, () => db.pushOccasion(hid, full), recordKeys('occasion', id))
    }
  },

  removeOccasion: (id) => {
    set((s) => ({ occasions: s.occasions.filter((o) => o.id !== id) }))
    if (get().householdId) {
      const op: PendingOp = { kind: 'occasionDelete', key: `occasionDelete:${id}`, payload: { id } }
      pushLatest(op, () => db.deleteOccasion(id), recordKeys('occasion', id))
    }
  },

  addCategory: (group, name) => {
    const trimmed = name.trim()
    const s = get()
    if (!trimmed || s.categories[group].includes(trimmed)) return 'exists'
    // 같은 이름이 다른 그룹에 있으면 거부 — 스텝마다 항목이 갈라져 "안 지워진다"가 된다
    const clash = findCategoryGroup(s.categories, trimmed, group)
    if (clash) return clash
    set({ categories: { ...s.categories, [group]: [...s.categories[group], trimmed] } })
    saveCategoryChange(s.householdId, { action: 'add', group, name: trimmed })
    return 'added'
  },

  removeCategory: (group, name) => {
    const s = get()
    set({ categories: { ...s.categories, [group]: s.categories[group].filter((c) => c !== name) } })
    saveCategoryChange(s.householdId, { action: 'remove', group, name })
  },

  runChildRecurring: (now = new Date()) => {
    const s = get()
    const rules = s.profile.childRecurring ?? []
    if (rules.length === 0) return
    // 내 구성원 번호를 모르면 서버가 기록을 거부한다 — 둘러보기(householdId 없음)는 화면에만 적는다
    if (s.householdId && !s.memberNo) return
    let changed = false
    const next = rules.map((rule) => {
      const due = dueMonths(rule, s.profile.childBirths?.[rule.child], now)
      if (due.length === 0) return rule
      for (const d of due) {
        if (d.skipped) continue
        const id = recurringId(rule.id, d.ym)
        if (get().confessions.some((c) => c.id === id)) continue
        get().addConfession({
          id,
          category: SUPPORT_INCOME,
          kind: 'income',
          amount: d.amount,
          note: rule.label,
          createdAt: payDate(d.ym, rule.day).toISOString(),
          child: rule.child,
          childKeep: rule.childKeep,
          gift: rule.childKeep && rule.gift ? true : undefined,
        })
      }
      changed = true
      return { ...rule, doneYm: due[due.length - 1].ym }
    })
    if (changed) get().updateProfile({ childRecurring: next })
  },

  changeMonthlySpends: (change) => {
    set((s) => ({
      profile: {
        ...s.profile,
        monthlySpends: change(s.profile.monthlySpends ?? []),
      },
    }))
    const hid = get().householdId
    if (hid) saveMonthlySpends(hid, change)
  },

  runMonthlySpends: (now = new Date()) => {
    const s = get()
    const rules = s.profile.monthlySpends ?? []
    // 내 구성원 번호를 모르면 서버가 기록을 거부한다 (아이 수당과 같은 규칙)
    if (rules.length === 0 || (s.householdId && !s.memberNo)) return
    const done = new Map<string, string>()
    for (const rule of rules) {
      const due = dueSpendMonths(rule, now)
      for (const ym of due) {
        const rec = spendRecord(rule, ym)
        if (!alreadyLogged(rec, get().confessions, rules)) get().addConfession(rec)
      }
      if (due.length) done.set(rule.id, due[due.length - 1])
    }
    if (done.size) get().changeMonthlySpends(markDone(done))
  },

  ensureIncomeCategories: () => {
    const s = get()
    // 아이를 등록한 집에만 — 아이를 나중에 등록하면 그때 넣는다
    if (!s.householdId || !(s.profile.childNames ?? []).length) return
    // 이 기기에서 한 번만 — 일부러 지운 집에 매번 되살아나지 않게
    const key = `moabuli.incomeCats.v1:${s.householdId}`
    try {
      if (localStorage.getItem(key)) return
      localStorage.setItem(key, '1')
    } catch {
      return
    }
    for (const name of [SUPPORT_INCOME, GIFT_INCOME]) {
      if (!get().categories.income.includes(name)) get().addCategory('income', name)
    }
  },

  repairAssetOwners: () => {
    const profile = get().profile
    for (const sn of get().snapshots) {
      const items = repairOwners(sn.items, profile)
      if (items) get().saveSnapshot({ ...sn, items })
    }
  },

  applyLoanSchedule: () => {
    const s = get()
    const ym = currentYm()
    const snap = resolveSnapshot(s.snapshots, ym)
    const today = new Date()
    let changed = false
    const items = snap.items.map((it) => {
      // 대출은 갚는 날마다 줄이고, 적금은 넣는 날마다 늘린다 (2026-11-24)
      const next = catchUpLoan(it, today) ?? catchUpSaving(it, today)
      if (next) changed = true
      return next ?? it
    })
    if (changed) get().saveSnapshot({ ym, items })
  },

  orderCategories: (group, names) => {
    const s = get()
    const change: CategoryChange = { action: 'order', group, names }
    const next = applyCategoryChanges(s.categories, [change])
    if (next === s.categories) return
    set({ categories: next })
    saveCategoryChange(s.householdId, change)
  },

  refreshCategories: async () => {
    const hid = get().householdId
    if (!hid) return
    try {
      set({ categories: await db.fetchCategories(hid) })
    } catch (err) {
      console.error('[sync] 카테고리 새로 읽기 실패:', err)
    }
  },

  resetData: () => {
    const hid = get().householdId
    if (get().guest) saveGuestSide({ entries: [], settles: [] })
    // 고백과 연말정산 입력도 함께 — "초기화해도 남아있어요" 신고의 원인
    set({ ledgers: [], snapshots: [], occasions: [], confessions: [] })
    localStorage.removeItem(YEAREND_SAVE_KEY)
    // 못 보낸 저장도 버린다 — 남겨 두면 다음에 보내져 지운 기록이 되살아났다 (보안 점검 5번)
    clearQueue()
    set(syncCounts())
    if (hid) db.clearHouseholdRecords(hid).catch(reportSyncError)
    // 매달 나가는 돈도 지운다 — 남겨 두면 처음부터 다시 쓰려는 집에 다음 달부터 또 적힌다
    if (get().profile.monthlySpends?.length) get().changeMonthlySpends(() => [])
  },

  importData: (data) => {
    set({
      // 매달 나가는 돈이 없는 옛 백업이면 지금 것을 남긴다
      profile: {
        ...data.profile,
        monthlySpends: data.profile.monthlySpends ?? get().profile.monthlySpends,
      },
      ledgers: data.ledgers,
      snapshots: data.snapshots,
      occasions: data.occasions,
      categories: data.categories,
      ...(data.confessions ? { confessions: data.confessions } : {}),
      ...(data.aliases ? { aliases: data.aliases } : {}),
    })
    const hid = get().householdId
    if (hid) db.replaceAllData(hid, data).catch(reportSyncError)
  },

  exportData: () => {
    const s = get()
    return {
      profile: s.profile,
      ledgers: s.ledgers,
      snapshots: s.snapshots,
      occasions: s.occasions,
      categories: s.categories,
      // 화면에 있는 건 최근 것뿐이라, 로그인한 집은 설정의 내보내기가 서버에서 전부 읽어 바꿔 넣는다
      confessions: s.confessions,
      aliases: s.aliases,
    }
  },
}))

// 프로필의 한 달 시작일을 날짜 → 달 계산(lib/format)에 맞춘다. 화면은 프로필이 바뀌면 다시 그려진다.
setMonthStartDay(useLedgerStore.getState().profile.monthStartDay)
useLedgerStore.subscribe((st, prev) => {
  if (st.profile.monthStartDay !== prev.profile.monthStartDay)
    setMonthStartDay(st.profile.monthStartDay)
})

// 로그인 없이 쓰는 중이면 바뀔 때마다 이 기기에 적어 둔다 (lib/guest) — 로그인하면 우리집 가계부로 옮긴다
const GUEST_FIELDS = [
  'profile',
  'ledgers',
  'snapshots',
  'occasions',
  'categories',
  'confessions',
  'aliases',
] as const
useLedgerStore.subscribe((st, prev) => {
  if (!st.guest || !prev.guest) return
  if (GUEST_FIELDS.some((k) => st[k] !== prev[k])) saveGuestData(st.exportData())
})
