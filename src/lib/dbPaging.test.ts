import { beforeEach, describe, expect, it, vi } from 'vitest'

// 한 번에 1,000건까지만 주는 가짜 서버 (2027-01-02 점검)
type Row = Record<string, unknown> & { id: string; member_no: number; card_owner: number | null }
const m = vi.hoisted(() => ({
  rows: [] as unknown[],
  updates: 0,
  failAfter: Infinity,
  rpc: null as null | (() => { error: unknown }),
  patches: [] as unknown[],
}))
vi.mock('./supabase', () => {
  const query = () => {
    let list = [...(m.rows as Row[])]
    let patch: Record<string, unknown> | null = null
    let lo = 0
    let hi = 999
    let one = false
    const q: Record<string, unknown> = {
      select: () => q,
      order: (k: string, o?: { ascending: boolean }) => {
        if (k === 'id') list.sort((a, b) => (a.id < b.id ? -1 : 1))
        void o
        return q
      },
      eq: (k: string, v: unknown) => {
        if (k === 'id') list = list.filter((r) => r.id === v)
        return q
      },
      in: (_k: string, ids: string[]) => {
        list = list.filter((r) => ids.includes(r.id))
        return q
      },
      gte: () => q,
      lt: () => q,
      not: () => q,
      limit: (n: number) => ((hi = n - 1), q),
      range: (a: number, b: number) => ((lo = a), (hi = Math.min(b, a + 999)), q),
      maybeSingle: () => ((one = true), q),
      update: (p: Record<string, unknown>) => ((patch = p), q),
      then: (res: (v: unknown) => unknown) => {
        if (patch) {
          m.patches.push(patch)
          if (++m.updates > m.failAfter)
            return Promise.resolve({ error: { message: 'Failed to fetch', code: '' } }).then(res)
          list.forEach((r) => Object.assign(r, patch))
          return Promise.resolve({ error: null }).then(res)
        }
        const data = list.slice(lo, hi + 1).map((r) => ({ ...r }))
        return Promise.resolve({ data: one ? (data[0] ?? null) : data, error: null }).then(res)
      },
    }
    return q
  }
  return { supabase: { from: query, rpc: async () => m.rpc!() } }
})
import * as db from './db'

const missing = () => ({ error: { code: 'PGRST202', message: 'not found' } })
const rows = () => m.rows as Row[]
const fill = (n: number) => {
  m.rows = Array.from({ length: n }, (_, i) => ({
    id: `r${String(i).padStart(5, '0')}`,
    member_no: i % 3 === 0 ? 2 : 1,
    card_owner: i % 2 ? 1 : null,
    amount: 1000,
    created_at: '2027-01-01T00:00:00Z',
    kind: 'variable',
    category: '식비',
  }))
}
const swapped = (before: Row[]) =>
  rows().every(
    (r, i) =>
      r.member_no === 3 - before[i].member_no &&
      r.card_owner === (before[i].card_owner ? 3 - before[i].card_owner! : null),
  )
const copy = () => rows().map((r) => ({ ...r }))

beforeEach(() => {
  localStorage.clear()
  m.updates = 0
  m.failAfter = Infinity
  m.patches = []
})

it('소비 기록이 1,000건을 넘어도 끝까지 읽는다 (계산-15)', async () => {
  fill(2300)
  expect(await db.fetchConfessionsBetween('h', new Date(0), new Date())).toHaveLength(2300)
  expect(await db.fetchConfessions('h', new Date(0))).toHaveLength(2300)
  expect(await db.fetchChildRecords('h')).toHaveLength(2300)
  expect(await db.fetchAllConfessions('h')).toHaveLength(2300)
})

describe('부부 자리 바꾸기 (계산-4)', () => {
  it('서버 함수가 있으면 그걸로 한 번에 — 앱은 기록을 따로 안 고친다', async () => {
    fill(10)
    m.rpc = () => {
      rows().forEach((r) => (r.member_no = 3 - r.member_no))
      return { error: null }
    }
    await db.swapConfessionMembers('h')
    expect(m.updates).toBe(0)
    expect(localStorage.length).toBe(0)
  })

  it('서버 함수가 아직 없어도 1,000건 넘는 기록까지 모두 바뀐다', async () => {
    fill(1500)
    m.rpc = missing
    const before = copy()
    await db.swapConfessionMembers('h')
    expect(swapped(before)).toBe(true)
  })

  it('중간에 끊긴 뒤 다시 누르면 남은 것만 이어서 바꾼다 — 그 사이 서버 함수가 생겼어도', async () => {
    fill(1500)
    m.rpc = missing
    const before = copy()
    m.failAfter = 5
    await expect(db.swapConfessionMembers('h')).rejects.toBeTruthy()
    expect(swapped(before)).toBe(false)
    m.failAfter = Infinity
    m.rpc = () => {
      throw new Error('반쯤 바뀐 걸 통째로 뒤집으면 안 된다')
    }
    await db.swapConfessionMembers('h')
    expect(swapped(before)).toBe(true)
    expect(localStorage.length).toBe(0)
  })

  it('서버는 바꿨는데 답을 못 받았으면, 다시 눌러도 도로 바꾸지 않는다', async () => {
    fill(5)
    const before = copy()
    const flip = () =>
      rows().forEach((r) => {
        r.member_no = 3 - r.member_no
        if (r.card_owner) r.card_owner = 3 - r.card_owner
      })
    m.rpc = () => {
      flip()
      return { error: { message: 'Failed to fetch', code: '' } }
    }
    await expect(db.swapConfessionMembers('h')).rejects.toBeTruthy()
    m.rpc = () => {
      flip()
      return { error: null }
    }
    await db.swapConfessionMembers('h')
    expect(swapped(before)).toBe(true)
  })
})

describe('프로필 저장 — 받은 칸만 (계산-18)', () => {
  it('안 바뀐 칸은 서버에 보내지 않고, 비운 색은 null로 보낸다', async () => {
    fill(1)
    await db.pushProfile('h', { member1Name: '현수', member1Color: undefined, goal: undefined })
    expect(m.patches).toEqual([{ member1_name: '현수', member1_color: null }])
    await db.pushProfile('h', { monthlySpends: [] })
    expect(m.patches).toHaveLength(1)
  })
})
