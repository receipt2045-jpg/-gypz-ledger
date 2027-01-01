import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_CATEGORIES } from './constants'
import type { Confession, OccasionEntry, Profile } from '../types'

// 저장이 실패했다 성공할 때 서버에 결국 무엇이 남는지 — 가짜 서버로 끝까지 본다 (2027-01-02 점검)
const srv = vi.hoisted(() => ({
  offline: false,
  rows: new Map<string, unknown>(),
  occ: new Map<string, unknown>(),
  profilePushes: [] as Record<string, unknown>[],
  load: null as null | (() => Promise<unknown[]>),
}))
vi.mock('./db', async (orig) => {
  const net = async (run: () => void) => {
    if (srv.offline) throw new Error('Failed to fetch')
    run()
  }
  return {
    ...(await orig<typeof import('./db')>()),
    insertConfession: (_h: string, c: Confession) =>
      net(() => {
        if (c.note === 'BAD') throw Object.assign(new Error('check'), { code: '23514' })
        srv.rows.set(c.id, c)
      }),
    deleteConfession: (id: string) => net(() => void srv.rows.delete(id)),
    pushOccasion: (_h: string, o: OccasionEntry) => net(() => void srv.occ.set(o.id, o)),
    deleteOccasion: (id: string) => net(() => void srv.occ.delete(id)),
    pushProfile: (_h: string, p: Partial<Profile>) => net(() => void srv.profilePushes.push(p)),
    fetchConfessions: () => srv.load!(),
    fetchHouseholdData: async () => ({
      inviteCode: 'x',
      aliases: {},
      profile: {
        member1Name: '남편',
        member2Name: '아내',
        childNames: [],
        targetNetWorth: 1,
        startYear: 2026,
      },
      ledgers: [],
      snapshots: [],
      occasions: [],
      categories: DEFAULT_CATEGORIES,
    }),
  }
})
import { flushPendingSync, useLedgerStore } from './store'

const settle = () => new Promise((r) => setTimeout(r, 5))
const rec = (id: string, amount: number): Confession => ({
  id,
  memberNo: 1,
  category: '식비',
  kind: 'variable',
  amount,
  createdAt: '2027-01-02T03:00:00Z',
})
const st = () => useLedgerStore.getState()
const serverAmounts = (m = srv.rows) => [...m.values()].map((c) => (c as Confession).amount)

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  localStorage.clear()
  srv.offline = false
  srv.rows.clear()
  srv.occ.clear()
  srv.profilePushes.length = 0
  useLedgerStore.setState({
    householdId: 'h1',
    memberNo: 1,
    status: 'ready',
    confessions: [],
    occasions: [],
    snapshots: [],
    pendingSync: 0,
    rejectedSync: 0,
  })
})

describe('고친 금액이 옛 금액으로 돌아가지 않는다 (계산-1)', () => {
  it('고치기가 실패한 뒤 다시 고쳐 성공하면, 옛 실패분을 다시 보내지 않는다', async () => {
    srv.rows.set('r1', rec('r1', 10_000))
    useLedgerStore.setState({ confessions: [rec('r1', 10_000)] })
    srv.offline = true
    st().updateConfession('r1', { amount: 20_000 })
    await settle()
    expect(st().pendingSync).toBe(1)
    srv.offline = false
    st().updateConfession('r1', { amount: 30_000 })
    await settle()
    expect(st().pendingSync).toBe(0)
    await flushPendingSync()
    expect(serverAmounts()).toEqual([30_000])
  })

  it('추가가 실패한 기록을 온라인에서 지우면 되살아나지 않는다', async () => {
    srv.offline = true
    const c = st().addConfession({ category: '식비', kind: 'variable', amount: 5_000 })
    await settle()
    srv.offline = false
    st().removeConfession(c.id)
    await settle()
    await flushPendingSync()
    expect(serverAmounts()).toEqual([])
  })

  it('경조사도 같다', async () => {
    srv.offline = true
    st().addOccasion({ date: '2027-01-02', category: '가족경조사', title: '축의금', amount: 1 })
    const id = st().occasions[0].id
    await settle()
    srv.offline = false
    st().updateOccasion(id, { amount: 2 })
    await settle()
    await flushPendingSync()
    expect(serverAmounts(srv.occ)).toEqual([2])

    srv.offline = true
    st().updateOccasion(id, { amount: 3 })
    await settle()
    srv.offline = false
    st().removeOccasion(id)
    await settle()
    await flushPendingSync()
    expect(serverAmounts(srv.occ)).toEqual([])
  })
})

it('저장된 기록을 오프라인에서 고치고 지우면 서버에서도 지워진다 (계산-2)', async () => {
  srv.rows.set('r1', rec('r1', 10_000))
  useLedgerStore.setState({ confessions: [rec('r1', 10_000)] })
  srv.offline = true
  st().updateConfession('r1', { amount: 20_000 })
  await settle()
  st().removeConfession('r1')
  await settle()
  srv.offline = false
  await flushPendingSync()
  expect(serverAmounts()).toEqual([])
})

describe('서버가 거절한 저장 (계산-19)', () => {
  it('뒤에 선 기록은 나가고, 거절된 건 남겨 알린다. 고쳐서 저장되면 알림이 사라진다', async () => {
    st().addConfession({ id: 'bad', category: '식비', kind: 'variable', amount: 1, note: 'BAD' })
    await settle()
    expect([st().pendingSync, st().rejectedSync]).toEqual([0, 1])
    srv.offline = true
    st().addConfession({ id: 'good', category: '식비', kind: 'variable', amount: 7_000 })
    await settle()
    srv.offline = false
    await flushPendingSync()
    expect(serverAmounts()).toEqual([7_000])
    expect([st().pendingSync, st().rejectedSync]).toEqual([0, 1])
    st().updateConfession('bad', { note: '고침' })
    await settle()
    expect(st().rejectedSync).toBe(0)
  })
})

describe('앱을 켜고 기록을 읽는 사이 (계산-5)', () => {
  it('그사이 적은 것·고친 것·지운 것이 읽어 온 목록에 덮이지 않는다', async () => {
    let done: (rows: unknown[]) => void = () => {}
    srv.load = () => new Promise((r) => (done = r))
    useLedgerStore.setState({
      householdId: 'h1',
      confessions: [rec('edit', 1), rec('gone', 2), rec('spouseDeleted', 3)],
    })
    const init = st().init({ householdId: 'h1', memberNo: 1 })
    await settle()
    const mine = st().addConfession({ category: '식비', kind: 'variable', amount: 9_000 })
    st().updateConfession('edit', { amount: 100 })
    st().removeConfession('gone')
    done([rec('edit', 1), rec('gone', 2), rec('spouse', 4)])
    await init
    const got = Object.fromEntries(st().confessions.map((c) => [c.id, c.amount]))
    expect(got).toEqual({ [mine.id]: 9_000, edit: 100, spouse: 4 })
  })

  it('아직 못 보낸 기록도 다시 켰을 때 화면에 남는다', async () => {
    srv.load = async () => []
    st().addConfession({ id: 'bad', category: '식비', kind: 'variable', amount: 1, note: 'BAD' })
    await settle()
    useLedgerStore.setState({ confessions: [] })
    await st().init({ householdId: 'h1', memberNo: 1 })
    expect(st().confessions.map((c) => c.id)).toEqual(['bad'])
  })

  it('로그인 전에 둘러보던 기록은 우리집 목록에 섞이지 않는다', async () => {
    srv.load = async () => [rec('ours', 1)]
    useLedgerStore.setState({ householdId: null, guest: true, confessions: [rec('guest', 5)] })
    await st().init({ householdId: 'h1', memberNo: 1 })
    expect(st().confessions.map((c) => c.id)).toEqual(['ours'])
  })
})

describe('프로필은 바뀐 칸만 보낸다 (계산-18)', () => {
  beforeEach(() => st().updateProfile({ member1Name: '남편', targetNetWorth: 1 }))

  it('이름을 고치면 이름만, 그대로면 아무것도 안 보낸다', async () => {
    await settle()
    srv.profilePushes.length = 0
    st().updateProfile({ member1Name: '현수', targetNetWorth: 1 })
    st().updateProfile({ member1Name: '현수' })
    await settle()
    expect(srv.profilePushes).toEqual([{ member1Name: '현수' }])
  })

  it('먼저 실패한 칸은 나중에 다른 칸이 성공해도 버려지지 않는다', async () => {
    await settle()
    srv.profilePushes.length = 0
    srv.offline = true
    st().updateProfile({ targetNetWorth: 500 })
    st().updateProfile({ member1Name: '현' })
    await settle()
    srv.offline = false
    st().updateProfile({ member1Name: '현수' })
    await settle()
    await flushPendingSync()
    expect(srv.profilePushes).toEqual([{ member1Name: '현수' }, { targetNetWorth: 500 }])
  })
})
