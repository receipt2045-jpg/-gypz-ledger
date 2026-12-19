import { beforeEach, describe, expect, it, vi } from 'vitest'
import { applyAutoLog, useAutoLogNotice } from './autoLogApply'
import { useLedgerStore } from './store'
import { seedStore } from '../test/renderScreen'
import { fetchAutoLogPending } from './autoLog'
import { deleteConfession, insertConfession } from './db'

// 결제 알림 바로 적기 (2026-12-20) — 확인함 건을 누르지 않아도 가계부에 적고, 취소되면 지운다

type Q = { table: string; patch?: Record<string, unknown>; eqs: Record<string, unknown> }
const calls: Q[] = []
let cancelledIds: string[] = []
let claimable: string[] = []

vi.mock('./supabase', () => {
  const builder = (table: string) => {
    const q: Q = { table, eqs: {} }
    const b: Record<string, unknown> = {}
    const chain = () => b
    Object.assign(b, {
      select: chain,
      update: (p: Record<string, unknown>) => ((q.patch = p), b),
      eq: (k: string, v: unknown) => ((q.eqs[k] = v), b),
      in: (k: string, v: unknown) => ((q.eqs[`in:${k}`] = v), b),
      gte: chain,
      limit: chain,
      order: chain,
      then: (ok: (r: unknown) => void) => {
        calls.push(q)
        let data: { id: string }[] = []
        if (!q.patch && q.eqs.status === 'cancelled') data = cancelledIds.map((id) => ({ id }))
        if (q.patch?.status === 'done')
          data = (q.eqs['in:id'] as string[])
            .filter((id) => claimable.includes(id))
            .map((id) => ({ id }))
        return Promise.resolve({ data, error: null }).then(ok)
      },
    })
    return b
  }
  return { supabase: { from: builder } }
})
vi.mock('./autoLog', async (orig) => ({
  ...(await orig<typeof import('./autoLog')>()),
  fetchAutoLogPending: vi.fn(),
}))
vi.mock('./db', async (orig) => ({
  ...(await orig<typeof import('./db')>()),
  insertConfession: vi.fn(async () => {}),
  deleteConfession: vi.fn(async () => {}),
}))

const at = (h: number) => {
  const d = new Date()
  d.setHours(h, 0, 0, 0)
  return d.toISOString()
}
const row = (id: string, amount: number, merchant: string, memberNo: 1 | 2 = 2) => ({
  id,
  memberNo,
  amount,
  merchant,
  hint: '',
  pay: '',
  paidAt: at(9),
})

beforeEach(() => {
  calls.length = 0
  cancelledIds = []
  claimable = []
  useAutoLogNotice.getState().clear()
  vi.mocked(insertConfession).mockClear()
  vi.mocked(deleteConfession).mockClear()
  seedStore({ memberNo: 2, confessions: [] })
  useLedgerStore.setState({ householdId: 'h1' })
  useLedgerStore.setState({ loadOlderConfessions: async () => 0 })
})

describe('결제 알림 바로 적기', () => {
  it('알림으로 온 결제를 그 사람 지출·카드로 바로 적고, 기록 id를 확인함 건 id로 둔다', async () => {
    vi.mocked(fetchAutoLogPending).mockResolvedValue([
      row('11111111-1111-4111-8111-111111111111', 5960, '쿠팡', 1),
      row('22222222-2222-4222-8222-222222222222', 5000, '스타벅스'),
    ])
    claimable = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222']
    const out = await applyAutoLog()
    expect(out).toHaveLength(2)
    const cs = useLedgerStore.getState().confessions
    const c = cs.find((x) => x.id === '11111111-1111-4111-8111-111111111111')!
    expect(c).toMatchObject({ amount: 5960, memberNo: 1, cardOwner: 1, kind: 'variable' })
    expect(useAutoLogNotice.getState().items.map((x) => x.label)).toEqual(['쿠팡', '스타벅스'])
  })

  it('다른 폰이 먼저 가져간 건은 적지 않는다', async () => {
    vi.mocked(fetchAutoLogPending).mockResolvedValue([row('a', 5000, '스타벅스')])
    claimable = []
    expect(await applyAutoLog()).toEqual([])
    expect(useLedgerStore.getState().confessions).toHaveLength(0)
  })

  it('같은 날 같은 금액을 손으로 이미 적었으면 두 번 적지 않는다', async () => {
    seedStore({
      memberNo: 2,
      confessions: [
        {
          id: 'm1',
          category: '외식',
          kind: 'variable',
          amount: 5000,
          memberNo: 2,
          createdAt: at(12),
        },
      ],
    })
    useLedgerStore.setState({ householdId: 'h1', loadOlderConfessions: async () => 0 })
    vi.mocked(fetchAutoLogPending).mockResolvedValue([row('a', 5000, '스타벅스')])
    claimable = ['a']
    expect(await applyAutoLog()).toEqual([])
    expect(useLedgerStore.getState().confessions).toHaveLength(1)
  })

  it('적은 뒤 취소 알림이 오면 그 기록을 지우고 확인함에서 치운다', async () => {
    seedStore({
      memberNo: 2,
      confessions: [
        {
          id: 'x1',
          category: '쇼핑',
          kind: 'variable',
          amount: 51500,
          memberNo: 2,
          createdAt: at(9),
        },
      ],
    })
    useLedgerStore.setState({ householdId: 'h1', loadOlderConfessions: async () => 0 })
    vi.mocked(fetchAutoLogPending).mockResolvedValue([])
    cancelledIds = ['x1', 'old-not-loaded']
    await applyAutoLog()
    expect(useLedgerStore.getState().confessions).toHaveLength(0)
    expect(deleteConfession).toHaveBeenCalledWith('old-not-loaded')
    expect(calls.some((q) => q.patch?.status === 'dismissed')).toBe(true)
  })
})
