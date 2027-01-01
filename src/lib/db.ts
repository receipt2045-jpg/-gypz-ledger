import { applyCategoryChanges, type CategoryChange } from './categoryChanges'
import { supabase } from './supabase'
import { forgetPushToken } from './pushNative'
import { forgetPaymentAlerts } from './paymentAlerts'
import { clearQueue } from './syncQueue'
import type { ChildRecord, GiftReport } from './childMoney'
import type { PeerRow } from './peerBenchmark'
import type {
  AppData,
  AssetSnapshot,
  Categories,
  Confession,
  MonthlyLedger,
  OccasionEntry,
  MonthlySpend,
  Profile,
} from '../types'

// ── 멤버십 / 가구 ─────────────────────────────

export interface Membership {
  householdId: string
  memberNo: 1 | 2
}

/** 우리집 구성원 수 (1이면 아직 혼자 쓰는 중) */
export async function fetchMemberCount(householdId: string): Promise<number> {
  const { count, error } = await supabase
    .from('household_members')
    .select('user_id', { count: 'exact', head: true })
    .eq('household_id', householdId)
  if (error) throw error
  return count ?? 1
}

export async function getMyMembership(): Promise<Membership | null> {
  // 배우자가 합류하면 가구 멤버가 2명이 되므로, 반드시 내 계정 행만 조회해야 함
  // (필터 없이 maybeSingle()을 쓰면 2행이 잡혀 에러가 남)
  const { data: auth } = await supabase.auth.getUser()
  const uid = auth.user?.id
  if (!uid) return null
  const { data, error } = await supabase
    .from('household_members')
    .select('household_id, member_no')
    .eq('user_id', uid)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  return { householdId: data.household_id, memberNo: data.member_no as 1 | 2 }
}

export async function createHousehold(): Promise<Membership> {
  const { data, error } = await supabase.rpc('create_household')
  if (error) throw error
  return { householdId: data.id, memberNo: 1 }
}

export async function joinHousehold(code: string): Promise<Membership> {
  const { data, error } = await supabase.rpc('join_household', { code })
  if (error) throw error
  // 틀린 코드면 서버가 빈 결과를 준다 — 틀린 시도를 세려고 오류 대신 (security-fix-2026-11-26.sql)
  if (!data?.id) throw new Error('초대 코드를 찾을 수 없어요')
  return { householdId: data.id, memberNo: 2 }
}

/**
 * 배우자 가계부로 옮기기 — 혼자 쓰던 가계부는 지우고 초대 코드의 가계부에 들어간다 (supabase/switch-household.sql).
 * 둘이 쓰는 가계부면 서버가 거부한다.
 */
export async function switchHousehold(code: string): Promise<void> {
  // 옮기기 전 가계부 — 옮긴 뒤 그 가계부 사진을 정리하려고. 못 읽어도 옮기기는 그대로
  let old: string | undefined
  try {
    const { data: mine } = await supabase
      .from('household_members')
      .select('household_id')
      .maybeSingle()
    old = (mine as { household_id?: string } | null)?.household_id
  } catch {
    old = undefined
  }
  const { data, error } = await supabase.rpc('switch_household', { code })
  if (error) throw error
  if (!data?.id) throw new Error('초대 코드를 찾을 수 없어요')
  // 지운 가계부의 못 보낸 저장이 새 가계부로 가지 않게 (보안 점검 5번, 2026-12-08)
  clearQueue()
  // 지운 가계부의 주식 사진도 지운다 — 사진 저장소는 표와 함께 지워지지 않는다 (보안 점검 10번)
  if (old && old !== data.id) {
    Promise.resolve()
      .then(() => supabase.functions.invoke('sweep-photos', { body: { householdId: old } }))
      .catch((e) => console.warn('[photos] 옛 가계부 사진 정리 실패', e))
  }
}

// ── 전체 데이터 로드 ──────────────────────────

export interface HouseholdData extends AppData {
  inviteCode: string
  aliases: Record<string, string> // 줄글 고백 학습 별칭 (단어 → 카테고리)
}

export async function fetchHouseholdData(householdId: string): Promise<HouseholdData> {
  const [hh, lg, sn, oc] = await Promise.all([
    supabase.from('households').select('*').eq('id', householdId).single(),
    supabase.from('ledgers').select('*').eq('household_id', householdId).order('ym'),
    supabase.from('snapshots').select('*').eq('household_id', householdId).order('ym'),
    supabase
      .from('occasions')
      .select('*')
      .eq('household_id', householdId)
      .order('date', { ascending: false }),
  ])
  const firstError = hh.error || lg.error || sn.error || oc.error
  if (firstError) throw firstError

  const h = hh.data
  const profile: Profile = {
    member1Name: h.member1_name,
    member2Name: h.member2_name,
    member1Color: h.member1_color ?? undefined,
    member2Color: h.member2_color ?? undefined,
    childNames: (h.child_names as string[] | null) ?? [],
    targetNetWorth: Number(h.target_net_worth),
    startYear: h.start_year,
    // 칸이 없는 옛 DB(마이그레이션 전)에서도 죽지 않게 — 없으면 '목표 넣기 전'으로 본다
    goal: (h.goal ?? undefined) as Profile['goal'],
    roadmap: (h.roadmap ?? undefined) as Profile['roadmap'],
    monthStartDay: h.month_start_day ?? undefined,
    // 아이 생일·매달 들어오는 돈 (2026-10-27, household-child-recurring.sql)
    childBirths: (h.child_births ?? undefined) as Profile['childBirths'],
    childRecurring: (h.child_recurring ?? undefined) as Profile['childRecurring'],
    // 홈에 보여줄 변동지출 (2026-12-21, household-home-cats.sql)
    homeCats: (h.home_cats ?? undefined) as Profile['homeCats'],
    // 매달 나가는 돈·할부 (2026-12-22, household-monthly-spends.sql)
    monthlySpends: (h.monthly_spends ?? undefined) as Profile['monthlySpends'],
    // 새해 목표 (2026-12-24, household-year-goals.sql)
    yearGoals: (h.year_goals ?? undefined) as Profile['yearGoals'],
  }
  const ledgers: MonthlyLedger[] = (lg.data ?? []).map((r) => ({
    ym: r.ym,
    items: r.items,
    closed: r.closed,
    settledMembers: r.settled_members,
    contributions: r.contributions ?? undefined,
  }))
  const snapshots: AssetSnapshot[] = (sn.data ?? []).map((r) => ({ ym: r.ym, items: r.items }))
  const occasions: OccasionEntry[] = (oc.data ?? []).map((r) => ({
    id: r.id,
    date: r.date,
    category: r.category,
    title: r.title,
    amount: Number(r.amount),
  }))

  return {
    profile,
    ledgers,
    snapshots,
    occasions,
    categories: h.categories as Categories,
    inviteCode: h.invite_code,
    // 줄글 고백 학습 별칭 (단어 → 카테고리, 가구 공유)
    aliases: (h.category_aliases as Record<string, string> | null) ?? {},
  }
}

/** 줄글 고백에서 학습한 별칭 저장 (가구 단위 — 부부가 함께 씀) */
export async function pushAliases(householdId: string, aliases: Record<string, string>) {
  const { error } = await supabase
    .from('households')
    .update({ category_aliases: aliases })
    .eq('id', householdId)
  if (error) throw error
}

/** 특정 월 가계부만 다시 읽기 — 정산 저장 직전, 배우자가 그사이 저장한 내용을 보존하기 위함 */
export async function fetchLedger(householdId: string, ym: string): Promise<MonthlyLedger | null> {
  const { data, error } = await supabase
    .from('ledgers')
    .select('*')
    .eq('household_id', householdId)
    .eq('ym', ym)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  return {
    ym: data.ym,
    items: data.items,
    closed: data.closed,
    settledMembers: data.settled_members,
    contributions: data.contributions ?? undefined,
  }
}

/** 특정 월 자산 스냅샷만 다시 읽기 — 저장 직전, 배우자가 그사이 추가한 자산을 보존하기 위함 */
export async function fetchSnapshot(
  householdId: string,
  ym: string,
): Promise<AssetSnapshot | null> {
  const { data, error } = await supabase
    .from('snapshots')
    .select('*')
    .eq('household_id', householdId)
    .eq('ym', ym)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  return { ym: data.ym, items: data.items }
}

// ── 저장 (각 스토어 액션과 1:1 대응) ──────────

export async function pushLedger(householdId: string, ledger: MonthlyLedger) {
  const { error } = await supabase.from('ledgers').upsert({
    household_id: householdId,
    ym: ledger.ym,
    items: ledger.items,
    closed: ledger.closed,
    settled_members: ledger.settledMembers ?? [],
    // 공동통장 (2026-10-07) — 칸이 없는 옛 DB에서도 저장이 되게, 정한 달만 보낸다
    ...(ledger.contributions ? { contributions: ledger.contributions } : {}),
    updated_at: new Date().toISOString(),
  })
  if (error) throw error
}

export async function pushSnapshot(householdId: string, snapshot: AssetSnapshot) {
  const { error } = await supabase.from('snapshots').upsert({
    household_id: householdId,
    ym: snapshot.ym,
    items: snapshot.items,
    updated_at: new Date().toISOString(),
  })
  if (error) throw error
}

/** 한 달 통째로 지우기 — 가계부와 자산을 같이 지운다 */
export async function deleteMonth(householdId: string, ym: string) {
  const results = await Promise.all([
    supabase.from('ledgers').delete().eq('household_id', householdId).eq('ym', ym),
    supabase.from('snapshots').delete().eq('household_id', householdId).eq('ym', ym),
  ])
  const err = results.find((r) => r.error)?.error
  if (err) throw err
}

export async function pushOccasion(householdId: string, entry: OccasionEntry) {
  // upsert — 고친 기록도 같은 길로 (2026-11-25 비정기 지출 표에서 고치기)
  const { error } = await supabase.from('occasions').upsert({
    id: entry.id,
    household_id: householdId,
    date: entry.date,
    category: entry.category,
    title: entry.title,
    amount: entry.amount,
  })
  if (error) throw error
}

export async function deleteOccasion(id: string) {
  const { error } = await supabase.from('occasions').delete().eq('id', id)
  if (error) throw error
}

/** 프로필 칸 → 서버 칸. monthlySpends는 pushMonthlySpends로만 저장한다 */
const PROFILE_COLUMNS: Partial<Record<keyof Profile, string>> = {
  member1Name: 'member1_name',
  member2Name: 'member2_name',
  member1Color: 'member1_color',
  member2Color: 'member2_color',
  childNames: 'child_names',
  targetNetWorth: 'target_net_worth',
  startYear: 'start_year',
  goal: 'goal', // household-goal.sql
  roadmap: 'roadmap', // household-roadmap.sql
  monthStartDay: 'month_start_day', // month-start-day.sql
  childBirths: 'child_births', // household-child-recurring.sql
  childRecurring: 'child_recurring',
  homeCats: 'home_cats', // household-home-cats.sql
  yearGoals: 'year_goals', // household-year-goals.sql
}

/** 받은 칸만 저장한다 — 안 바뀐 칸까지 보내면 배우자가 방금 고친 것을 옛 값으로 되돌린다 (2027-01-02) */
export async function pushProfile(householdId: string, patch: Partial<Profile>) {
  const row: Record<string, unknown> = {}
  for (const [field, value] of Object.entries(patch) as [keyof Profile, unknown][]) {
    const column = PROFILE_COLUMNS[field]
    if (!column) continue
    // 색은 비울 수 있다. 나머지는 값이 없으면 보내지 않는다(칸이 없는 옛 DB에서 저장 전체가 실패한다)
    if (value !== undefined) row[column] = value
    else if (field === 'member1Color' || field === 'member2Color') row[column] = null
    else if (field === 'childNames') row[column] = []
  }
  if (Object.keys(row).length === 0) return
  const { error } = await supabase.from('households').update(row).eq('id', householdId)
  if (error) throw error
}

/** 매달 나가는 돈 — 배우자가 그 사이 바꾼 것까지 (프로필 저장과 따로 둬서 서로 덮어쓰지 않는다) */
export async function fetchMonthlySpends(householdId: string): Promise<MonthlySpend[]> {
  const { data, error } = await supabase
    .from('households')
    .select('monthly_spends')
    .eq('id', householdId)
    .single()
  if (error) throw error
  return (data.monthly_spends as MonthlySpend[] | null) ?? []
}

export async function pushMonthlySpends(householdId: string, list: MonthlySpend[]) {
  const { error } = await supabase
    .from('households')
    .update({ monthly_spends: list })
    .eq('id', householdId)
  if (error) throw error
}

/** 서버에 있는 지금 카테고리 — 배우자·다른 기기에서 추가한 것까지 */
export async function fetchCategories(householdId: string): Promise<Categories> {
  const { data, error } = await supabase
    .from('households')
    .select('categories')
    .eq('id', householdId)
    .single()
  if (error) throw error
  return data.categories as Categories
}

/** 서버 최신 목록에 이 변경만 얹어 저장하고, 합쳐진 목록을 돌려준다 (lib/categoryChanges.ts) */
export async function changeCategories(
  householdId: string,
  changes: CategoryChange[],
): Promise<Categories> {
  const merged = applyCategoryChanges(await fetchCategories(householdId), changes)
  await pushCategories(householdId, merged)
  return merged
}

export async function pushCategories(householdId: string, categories: Categories) {
  const { error } = await supabase.from('households').update({ categories }).eq('id', householdId)
  if (error) throw error
}

// ── 일일 고백 (confessions) ────────────────────

/** 아이 앞으로 들어온 돈 전부 (2026-10-27) — 62일 밖까지. 자산 탭 아이 카드(올해 합계·10년 증여)용 */
export async function fetchChildRecords(householdId: string): Promise<ChildRecord[]> {
  const rows = await readAll<any>((from, to) =>
    supabase
      .from('confessions')
      .select('id, child, category, amount, child_keep, gift, created_at')
      .eq('household_id', householdId)
      .not('child', 'is', null)
      .order('created_at')
      .order('id')
      .range(from, to),
  )
  return rows.map((r) => ({
    id: r.id as string | undefined,
    child: r.child,
    category: r.category,
    amount: Number(r.amount),
    childKeep: r.child_keep !== false,
    gift: r.gift === true,
    createdAt: r.created_at,
  }))
}

// ── 증여 신고 기록 (2026-10-27, supabase/child-gift-reports.sql) ──
export async function fetchGiftReports(householdId: string): Promise<GiftReport[]> {
  const { data, error } = await supabase
    .from('child_gift_reports')
    .select('id, child, reported_on, amount, kind, note')
    .eq('household_id', householdId)
    .order('reported_on', { ascending: false })
  if (error) throw error
  return (data ?? []).map((r) => ({
    id: r.id,
    child: r.child,
    reportedOn: r.reported_on,
    amount: Number(r.amount),
    kind: r.kind,
    note: r.note ?? undefined,
  }))
}

export async function insertGiftReport(
  householdId: string,
  r: Omit<GiftReport, 'id'>,
): Promise<GiftReport> {
  const { data, error } = await supabase
    .from('child_gift_reports')
    .insert({
      household_id: householdId,
      child: r.child,
      reported_on: r.reportedOn,
      amount: r.amount,
      kind: r.kind,
      note: r.note ?? null,
    })
    .select('id')
    .single()
  if (error) throw error
  return { ...r, id: data.id }
}

export async function deleteGiftReport(id: string): Promise<void> {
  const { error } = await supabase.from('child_gift_reports').delete().eq('id', id)
  if (error) throw error
}

/**
 * 끝까지 읽기. 서버는 한 번에 1,000건까지만 주고, 넘는 건 말없이 자른다 (2027-01-02).
 * 쪽 사이에 빠지거나 겹치지 않게 부르는 쪽에서 순서를 끝까지(같은 시각이면 id로) 정해 둔다.
 */
async function readAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>,
): Promise<T[]> {
  const size = 1000
  const out: T[] = []
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1)
    if (error) throw error
    const rows = (data ?? []) as T[]
    out.push(...rows)
    if (rows.length < size) return out
  }
}

/** 앱을 열 때 읽는 소비 기록 기간 — 그 앞은 필요할 때 fetchConfessionsBetween으로 */
export const CONFESSION_WINDOW_DAYS = 62

export function confessionWindowStart(now = new Date()): Date {
  const since = new Date(now)
  since.setDate(since.getDate() - CONFESSION_WINDOW_DAYS)
  return since
}

/** 최근 62일 고백 로그 (스트릭 계산 + 월 로그 표시용) */
export async function fetchConfessions(
  householdId: string,
  since: Date = confessionWindowStart(),
): Promise<Confession[]> {
  const rows = await readAll((from, to) =>
    supabase
      .from('confessions')
      .select('*')
      .eq('household_id', householdId)
      .gte('created_at', since.toISOString())
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, to),
  )
  return rows.map(rowToConfession)
}

/**
 * 62일보다 앞선 소비 기록 (2026-11-17 의견: "이전에 입력해둔 소비기록이 사라져요").
 * 지난달을 열거나 '지난 기록 더 보기'를 누를 때 [from, to) 사이만 더 읽는다.
 */
export async function fetchConfessionsBetween(
  householdId: string,
  from: Date,
  to: Date,
): Promise<Confession[]> {
  const rows = await readAll((lo, hi) =>
    supabase
      .from('confessions')
      .select('*')
      .eq('household_id', householdId)
      .gte('created_at', from.toISOString())
      .lt('created_at', to.toISOString())
      .order('created_at', { ascending: false })
      .order('id')
      .range(lo, hi),
  )
  return rows.map(rowToConfession)
}

/** 소비 기록 전부 — 백업용. 서버는 한 번에 1,000건까지라 나눠 읽는다 (2026-11-19) */
export async function fetchAllConfessions(householdId: string): Promise<Confession[]> {
  const rows = await readAll((from, to) =>
    supabase
      .from('confessions')
      .select('*')
      .eq('household_id', householdId)
      .order('created_at', { ascending: true })
      .order('id')
      .range(from, to),
  )
  return rows.map(rowToConfession)
}

function rowToConfession(r: any): Confession {
  return {
    id: r.id,
    memberNo: r.member_no as 1 | 2,
    category: r.category,
    kind: r.kind,
    amount: Number(r.amount),
    note: r.note ?? undefined,
    cardOwner: (r.card_owner ?? undefined) as 1 | 2 | undefined,
    cash: r.paid_cash === true ? true : undefined,
    shared: r.shared === true ? true : undefined,
    child: r.child ?? undefined,
    childKeep: r.child ? r.child_keep !== false : undefined,
    gift: r.gift === true ? true : undefined,
    createdAt: r.created_at,
  }
}

// ── 구성원 1·2 자리 바꾸기 ─────────────────────

const SWAP_KEY = 'moabuli.memberSwap.v1'
type SwapRow = { id: string; member_no: number; card_owner: number | null }
/**
 * 끝을 못 본 자리 바꾸기. 다시 눌렀을 때 이미 바뀐 기록을 도로 바꾸지 않으려고 적어 둔다.
 * - probe: 서버 함수를 부르기 전 기록 하나의 번호. 답을 못 받았을 때 바뀌었는지 이걸로 안다
 * - plan: 서버 함수가 없을 때 기록마다 바꿀 번호
 */
type SwapState = { hid: string; probe?: SwapRow; plan?: SwapRow[] }

function readSwap(householdId: string): SwapState | null {
  try {
    const st = JSON.parse(localStorage.getItem(SWAP_KEY) ?? 'null') as SwapState | null
    return st?.hid === householdId ? st : null
  } catch {
    return null
  }
}

const flip = (n: number) => (n === 1 ? 2 : 1)
const flipRow = (r: SwapRow): SwapRow => ({
  id: r.id,
  member_no: flip(r.member_no),
  card_owner: r.card_owner ? flip(r.card_owner) : null,
})

/**
 * 구성원 1·2 자리 바꾸기 — 이 가구의 모든 소비 기록(62일 밖까지)의 번호를 맞바꾼다 (lib/memberSwap).
 * 서버 함수 하나로 전부 바뀌거나 전부 안 바뀐다 (2027-01-02, supabase/audit-fixes-2027-01-02-calc.sql).
 * 그 SQL을 아직 안 돌린 서버면 나눠서 바꾸되, 중간에 끊기면 다음에 남은 것만 이어서 바꾼다.
 */
export async function swapConfessionMembers(householdId: string) {
  const left = readSwap(householdId)
  if (left?.plan) return swapByPlan(householdId, left.plan)

  const { data, error } = await supabase
    .from('confessions')
    .select('id, member_no, card_owner')
    .eq('household_id', householdId)
    .order('created_at', { ascending: false })
    .limit(1)
  if (error) throw error
  const first = (data ?? [])[0] as SwapRow | undefined
  if (!first) return // 바꿀 기록이 없다

  if (left?.probe) {
    // 지난번에 답을 못 받았다 — 그때 이미 바뀌었으면 또 바꾸지 않는다
    const { data: now, error: probeError } = await supabase
      .from('confessions')
      .select('id, member_no, card_owner')
      .eq('id', left.probe.id)
      .maybeSingle()
    if (probeError) throw probeError
    if (now && now.member_no !== left.probe.member_no) {
      localStorage.removeItem(SWAP_KEY)
      return
    }
  }

  localStorage.setItem(SWAP_KEY, JSON.stringify({ hid: householdId, probe: first }))
  const { error: rpcError } = await supabase.rpc('swap_confession_members', { hid: householdId })
  if (rpcError && isMissingRpc(rpcError)) return swapByPlan(householdId, [])
  // 연결이 끊겨 답을 못 받은 것만 적어 둔 채로 둔다. 서버가 거절했으면 하나도 안 바뀐 것이다
  if (!rpcError || rpcError.code) localStorage.removeItem(SWAP_KEY)
  if (rpcError) throw rpcError
}

const isMissingRpc = (e: { code?: string }) => e.code === 'PGRST202' || e.code === '42883'

/** 서버 함수가 없을 때 — 바꿀 번호를 먼저 다 정해 적어 두고, 아직 안 맞는 기록만 고친다 */
async function swapByPlan(householdId: string, saved: SwapRow[]) {
  const rows = await readAll<SwapRow>((from, to) =>
    supabase
      .from('confessions')
      .select('id, member_no, card_owner')
      .eq('household_id', householdId)
      .order('id')
      .range(from, to),
  )
  const target = new Map(saved.map((r) => [r.id, r]))
  // 끊긴 뒤에 새로 적은 기록은 아직 옛 번호다
  for (const r of rows) if (!target.has(r.id)) target.set(r.id, flipRow(r))
  localStorage.setItem(
    SWAP_KEY,
    JSON.stringify({ hid: householdId, plan: [...target.values()] } satisfies SwapState),
  )
  // 같은 번호로 바꿀 기록끼리 100건씩 묶어 한 번에
  const groups = new Map<string, SwapRow[]>()
  for (const r of rows) {
    const t = target.get(r.id)!
    if (t.member_no === r.member_no && t.card_owner === r.card_owner) continue
    const key = `${t.member_no}:${t.card_owner}`
    groups.set(key, [...(groups.get(key) ?? []), t])
  }
  for (const list of groups.values())
    for (let i = 0; i < list.length; i += 100) {
      const { error } = await supabase
        .from('confessions')
        .update({ member_no: list[0].member_no, card_owner: list[0].card_owner })
        .in(
          'id',
          list.slice(i, i + 100).map((r) => r.id),
        )
      if (error) throw error
    }
  localStorage.removeItem(SWAP_KEY)
}

/** 고백 삭제 — RLS가 '내가 쓴 것'만 허용한다 (배우자 것은 서버가 거부) */
export async function deleteConfession(id: string) {
  const { error } = await supabase.from('confessions').delete().eq('id', id)
  if (error) throw error
}

/**
 * 기록 저장 — 새로 적기와 고치기를 한 길로 보낸다(id 기준 upsert).
 * 고치기도 같은 'confession' 큐 키를 쓰므로, 오프라인에서 적고 고치면
 * 큐에는 마지막 모습 하나만 남는다.
 */
export async function insertConfession(householdId: string, c: Confession) {
  const { error } = await supabase.from('confessions').upsert({
    id: c.id,
    household_id: householdId,
    member_no: c.memberNo,
    category: c.category,
    kind: c.kind,
    amount: c.amount,
    note: c.note ?? null,
    card_owner: c.cardOwner ?? null,
    // 공동·현금은 고치기(2026-10-27)에서 끌 수도 있어서 늘 보낸다 — upsert라 안 보내면 예전 값이 남는다.
    // (confession-shared.sql · confession-paid-cash.sql 칸은 운영 DB에 다 있다)
    paid_cash: !!c.cash,
    shared: !!c.shared,
    // 아이 앞으로 들어온 돈 (2026-10-27, confession-child.sql)
    child: c.child ?? null,
    child_keep: c.child ? c.childKeep !== false : null,
    gift: !!c.gift,
    created_at: c.createdAt,
  })
  if (error) throw error
}

// ── 맞춤 리포트 신청 ───────────────────────────
// 사람이 직접 가계부를 열어보는 서비스라, 신청과 열람 동의를 한 행에 남긴다.

export interface ReportRequest {
  id: string
  email: string
  contact?: string // 카톡 닉네임 (선택)
  note?: string
  consentAt: string
  revokedAt: string | null
  status: 'requested' | 'paid' | 'writing' | 'done' | 'canceled'
  paidAt: string | null
  createdAt: string
}

export async function fetchReportRequests(householdId: string): Promise<ReportRequest[]> {
  const { data, error } = await supabase
    .from('report_requests')
    .select('*')
    .eq('household_id', householdId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map((r) => ({
    id: r.id,
    email: r.email ?? r.contact ?? '',
    contact: r.contact ?? undefined,
    note: r.note ?? undefined,
    consentAt: r.consent_at,
    revokedAt: r.revoked_at,
    status: r.status,
    paidAt: r.paid_at ?? null,
    createdAt: r.created_at,
  }))
}

/** 신청 = 동의. 동의 없이 부르지 않는다(화면에서 체크를 강제). */
export async function insertReportRequest(
  householdId: string,
  input: { email: string; contact?: string; note?: string },
) {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) throw new Error('로그인이 필요해요')
  const { error } = await supabase.from('report_requests').insert({
    household_id: householdId,
    user_id: auth.user.id,
    email: input.email,
    contact: input.contact ?? null,
    note: input.note ?? null,
    consent_at: new Date().toISOString(),
  })
  if (error) throw error
}

/** 열람 동의 철회 */
export async function revokeReportConsent(requestId: string) {
  const { error } = await supabase.rpc('revoke_report_consent', { request_id: requestId })
  if (error) throw error
}

// ── 사용자 의견 (feedback) ─────────────────────
// 운영자만 읽을 수 있고, 사용자는 자기 의견만 남길 수 있음(RLS).
export async function sendFeedback(input: {
  rating: number | null // 1~5 (선택)
  message: string
  screen?: string // 어느 화면에서 보냈는지
}) {
  const { data: auth } = await supabase.auth.getUser()
  const { error } = await supabase.from('feedback').insert({
    user_id: auth.user?.id ?? null,
    rating: input.rating,
    message: input.message,
    screen: input.screen ?? null,
    app_version: 'v1.0',
  })
  if (error) throw error
}

/** 로그아웃 — 이 폰으로 그 사람 알림이 더 가지 않게 토큰부터 지운다(웹·플러그인 없는 앱은 아무것도 안 함). 모든 로그아웃은 이걸 쓴다 */
export async function signOutEverywhere() {
  // 못 보낸 저장은 이 계정 것 — 다음에 로그인하는 사람 가계부로 보내지 않게 버린다 (보안 점검 5번, 2026-12-08)
  clearQueue()
  try {
    await forgetPushToken()
  } catch (err) {
    console.warn('[push] 로그아웃 전 토큰 지우기', err)
  }
  await forgetPaymentAlerts()
  await supabase.auth.signOut()
}

/**
 * 회원 탈퇴: 내 가구·모든 데이터와 로그인 계정까지 지운다 (Edge Function delete-account).
 * 2026-11-26 보안 점검: 예전엔 RPC delete_my_account만 불러서 로그인 계정과 계정에 묶인 기록이 남았다.
 */
export async function deleteMyAccount() {
  // 아이폰 앱에서 Apple로 가입한 계정은 Apple 창으로 한 번 더 확인해 Apple 연결까지 끊는다 (2026-12-21, 심사 5.1.1(v))
  const { data: who } = await supabase.auth.getUser()
  const { appleCodeForDelete } = await import('./appleLogin')
  const apple = await appleCodeForDelete(who.user?.app_metadata?.providers as string[] | undefined)
  if (apple === 'cancel') throw new Error('Apple 계정 확인을 마쳐야 탈퇴돼요')
  clearQueue()
  const { data, error } = await supabase.functions.invoke('delete-account', {
    body: apple === 'skip' ? {} : { appleCode: apple },
  })
  if (error || !(data as { ok?: boolean } | null)?.ok) throw new Error('잠시 뒤 다시 해 주세요')
}

/** 모든 기록 삭제 (가구/멤버십은 유지) */
export async function clearHouseholdRecords(householdId: string) {
  // 서버 RPC가 고백까지 한 번에 지운다. 고백 삭제 정책은 '내 것만'이라
  // 클라이언트에서 지우면 배우자 고백이 남는다 — 그래서 security definer 함수를 쓴다.
  const { error } = await supabase.rpc('reset_household')
  if (!error) return
  // RPC가 아직 없으면(마이그레이션 전) 예전 방식으로 — 고백만 못 지운다
  if (error.code !== 'PGRST202' && error.code !== '42883') throw error
  const results = await Promise.all([
    supabase.from('ledgers').delete().eq('household_id', householdId),
    supabase.from('snapshots').delete().eq('household_id', householdId),
    supabase.from('occasions').delete().eq('household_id', householdId),
    supabase.from('confessions').delete().eq('household_id', householdId),
  ])
  const err = results.find((r) => r.error)?.error
  if (err) throw err
}

/** JSON 가져오기: 기존 기록을 지우고 통째로 교체 */
export async function replaceAllData(householdId: string, data: AppData) {
  // 옛 백업(소비 기록 없음)이면 서버의 소비 기록을 남겨 둔다 — 지우면 되살릴 길이 없다 (2026-11-19 점검)
  const keepConfessions = data.confessions ? null : await fetchAllConfessions(householdId)
  await clearHouseholdRecords(householdId)
  const confessions = data.confessions ?? keepConfessions ?? []
  for (let i = 0; i < confessions.length; i += 200)
    await Promise.all(confessions.slice(i, i + 200).map((c) => insertConfession(householdId, c)))
  await Promise.all([
    // 백업에 색·아이가 없으면 비운다 (예전과 같게)
    pushProfile(householdId, {
      member1Color: undefined,
      member2Color: undefined,
      childNames: undefined,
      ...data.profile,
    }),
    // 매달 나가는 돈이 든 백업만 — 없는 옛 백업이면 지금 것을 남긴다
    ...(data.profile.monthlySpends
      ? [pushMonthlySpends(householdId, data.profile.monthlySpends)]
      : []),
    pushCategories(householdId, data.categories),
    ...data.ledgers.map((l) => pushLedger(householdId, l)),
    ...data.snapshots.map((s) => pushSnapshot(householdId, s)),
    ...data.occasions.map((o) => pushOccasion(householdId, o)),
  ])
}

// ── 고정비 또래 비교 ───────────────────────────
// 서버가 분포만 계산해서 준다. 남의 금액은 넘어오지 않는다.
export async function fetchPeerBenchmark(): Promise<PeerRow[]> {
  const { data, error } = await supabase.rpc('fixed_cost_benchmark')
  if (error) throw error
  return (data ?? []) as PeerRow[]
}
