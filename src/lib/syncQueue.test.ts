import { describe, expect, it } from 'vitest'
import {
  QUEUE_KEY,
  clearQueue,
  dropQueued,
  enqueue,
  flushQueue,
  isRejected,
  mergeOp,
  migrateLegacyQueue,
  pendingCount,
  rejectedCount,
  type PendingOp,
} from './syncQueue'
import type { MonthlyLedger, OccasionEntry } from '../types'

const ledger = (ym: string, amount: number): PendingOp => ({
  kind: 'ledger',
  key: `ledger:${ym}`,
  payload: {
    ym,
    items: [
      { id: 'a', group: 'variable', category: '식비', member: 1, planned: 0, actual: amount },
    ],
    closed: false,
  } as MonthlyLedger,
})

const occasion = (id: string): PendingOp => ({
  kind: 'occasion',
  key: `occasion:${id}`,
  payload: {
    id,
    date: '2026-08-01',
    category: '가족경조사',
    title: '축의금',
    amount: 100000,
  } as OccasionEntry,
})

const occasionDelete = (id: string): PendingOp => ({
  kind: 'occasionDelete',
  key: `occasionDelete:${id}`,
  payload: { id },
})

describe('mergeOp — 재시도 큐 병합', () => {
  it('새 key는 뒤에 추가된다', () => {
    const list = mergeOp([], ledger('2026-08', 100))
    expect(list).toHaveLength(1)
  })

  it('같은 달을 다시 저장하면 최신 것만 남는다', () => {
    // 오래된 상태를 나중에 replay 해서 최신 저장을 되돌리는 사고 방지
    let list = mergeOp([], ledger('2026-08', 100))
    list = mergeOp(list, ledger('2026-08', 999))
    expect(list).toHaveLength(1)
    expect((list[0].payload as MonthlyLedger).items[0].actual).toBe(999)
  })

  it('다른 달은 각각 남는다', () => {
    let list = mergeOp([], ledger('2026-08', 100))
    list = mergeOp(list, ledger('2026-09', 200))
    expect(list.map((o) => o.key)).toEqual(['ledger:2026-08', 'ledger:2026-09'])
  })

  it('교체해도 순서는 유지된다', () => {
    let list = mergeOp([], ledger('2026-08', 100))
    list = mergeOp(list, ledger('2026-09', 200))
    list = mergeOp(list, ledger('2026-08', 300))
    expect(list.map((o) => o.key)).toEqual(['ledger:2026-08', 'ledger:2026-09'])
  })

  // 대기 중인 게 '이미 저장된 기록을 고친 것'이면 상쇄할 때 삭제가 서버에 안 갔다 (2027-01-02 점검)
  it('못 보낸 경조사를 지우면 추가는 버리고 지우기만 남는다', () => {
    let list = mergeOp([], occasion('x1'))
    list = mergeOp(list, occasionDelete('x1'))
    expect(list).toEqual([occasionDelete('x1')])
  })

  it('못 보낸 고백을 지우면 추가·고치기는 버리고 지우기만 남는다', () => {
    const add: PendingOp = {
      kind: 'confession',
      key: 'confession:c1',
      payload: { id: 'c1' } as never,
    }
    const del: PendingOp = {
      kind: 'confessionDelete',
      key: 'confessionDelete:c1',
      payload: { id: 'c1' },
    }
    let list = mergeOp([], add)
    list = mergeOp(list, del)
    expect(list).toEqual([del])
    // 두 번 지워도 한 건
    expect(mergeOp(list, del)).toEqual([del])
    // 이미 보낸 고백을 지우면 삭제 요청만 남는다
    expect(mergeOp([], del)).toEqual([del])
  })

  it('이미 보낸 경조사를 지우면 삭제 요청이 큐에 남는다', () => {
    const list = mergeOp([], occasionDelete('sent-1'))
    expect(list).toHaveLength(1)
    expect(list[0].kind).toBe('occasionDelete')
  })

  it('경조사 삭제가 다른 항목을 건드리지 않는다', () => {
    let list = mergeOp([], occasion('keep'))
    list = mergeOp(list, occasion('drop'))
    list = mergeOp(list, occasionDelete('drop'))
    expect(list.map((o) => o.key)).toEqual(['occasion:keep', 'occasionDelete:drop'])
  })

  it('프로필·카테고리는 종류당 한 건만 쌓인다', () => {
    const p = (n: string): PendingOp => ({
      kind: 'profile',
      key: 'profile',
      payload: { member1Name: n } as never,
    })
    let list = mergeOp([], p('남편'))
    list = mergeOp(list, p('신랑'))
    expect(list).toHaveLength(1)
    expect((list[0].payload as { member1Name: string }).member1Name).toBe('신랑')
  })

  it('고백은 id마다 따로 쌓인다 (덮어쓰지 않음)', () => {
    const c = (id: string): PendingOp => ({
      kind: 'confession',
      key: `confession:${id}`,
      payload: { id } as never,
    })
    let list = mergeOp([], c('c1'))
    list = mergeOp(list, c('c2'))
    expect(list).toHaveLength(2)
  })
})

describe('dropQueued — 바로 보내기에 성공하면 옛 실패분을 버린다 (2026-11-17)', () => {
  it('같은 key만 지우고 나머지는 남긴다', () => {
    localStorage.removeItem(QUEUE_KEY)
    const ledgerOp = (ym: string): PendingOp => ({
      kind: 'ledger',
      key: `ledger:${ym}`,
      payload: { ym, items: [], closed: false },
    })
    enqueue(ledgerOp('2026-10'))
    enqueue(ledgerOp('2026-11'))
    dropQueued('ledger:2026-11')
    expect(pendingCount()).toBe(1)
    dropQueued('ledger:2026-10')
    expect(pendingCount()).toBe(0)
  })
})

describe('flushQueue — 보내는 사이 바뀐 큐를 덮어쓰지 않는다 (2026-11-19 점검)', () => {
  it('보내는 사이 바로 저장에 성공해 지운 옛 실패분이 되살아나지 않는다', async () => {
    localStorage.removeItem(QUEUE_KEY)
    enqueue(ledger('2026-10', 100))
    enqueue(ledger('2026-11', 200))
    const sent: string[] = []
    await flushQueue('h1', async (op) => {
      sent.push(op.key)
      // 첫 건을 보내는 사이 사용자가 11월을 다시 저장했고 바로 성공했다
      if (op.key === 'ledger:2026-10') dropQueued('ledger:2026-11')
    })
    expect(sent).toEqual(['ledger:2026-10'])
    expect(pendingCount()).toBe(0)
  })

  it('보내는 사이 새로 실패해 넣은 저장은 남는다', async () => {
    localStorage.removeItem(QUEUE_KEY)
    enqueue(ledger('2026-10', 100))
    let first = true
    const left = await flushQueue('h1', async () => {
      if (first) {
        first = false
        enqueue(ledger('2026-11', 300))
        return
      }
      throw new Error('offline')
    })
    expect(left).toBe(1)
    expect(JSON.parse(localStorage.getItem(QUEUE_KEY)!)[0].key).toBe('ledger:2026-11')
  })

  it('보내는 사이 같은 달이 더 새 내용으로 바뀌면 새 내용을 한 번 더 보낸다', async () => {
    localStorage.removeItem(QUEUE_KEY)
    enqueue(ledger('2026-10', 100))
    const amounts: number[] = []
    await flushQueue('h1', async (op) => {
      const amt = (op.payload as MonthlyLedger).items[0].actual
      amounts.push(amt)
      if (amt === 100) enqueue(ledger('2026-10', 999))
    })
    expect(amounts).toEqual([100, 999])
    expect(pendingCount()).toBe(0)
  })
})

describe('서버가 거절한 저장은 따로 빼 두고 나머지를 보낸다 (2027-01-02 점검)', () => {
  const rejected = Object.assign(new Error('check violation'), { code: '23514' })

  it('거절된 것 뒤에 선 저장도 나가고, 거절된 건 지우지 않고 남긴다', async () => {
    localStorage.removeItem(QUEUE_KEY)
    enqueue(ledger('2026-10', 100))
    enqueue(ledger('2026-11', 200))
    const sent: string[] = []
    const send = async (op: PendingOp) => {
      if (op.key === 'ledger:2026-10') throw rejected
      sent.push(op.key)
    }
    expect(await flushQueue('h1', send)).toBe(0)
    expect(sent).toEqual(['ledger:2026-11'])
    expect(rejectedCount()).toBe(1)
    expect(JSON.parse(localStorage.getItem(QUEUE_KEY)!)[0].payload.ym).toBe('2026-10')

    // 서버 쪽이 고쳐지면 다음 차례에 나간다
    await flushQueue('h1', async () => {})
    expect(rejectedCount()).toBe(0)
  })

  it('연결이 끊긴 거면 멈추고 순서 그대로 남긴다', async () => {
    localStorage.removeItem(QUEUE_KEY)
    enqueue(ledger('2026-10', 100))
    enqueue(ledger('2026-11', 200))
    let calls = 0
    const left = await flushQueue('h1', async () => {
      calls++
      throw { message: 'TypeError: Failed to fetch', code: '' }
    })
    expect([left, calls, rejectedCount()]).toEqual([2, 1, 0])
  })

  it('거절과 연결 문제를 나눈다', () => {
    for (const code of ['23514', '22P02', '42501', 'P0001', 'PGRST204'])
      expect(isRejected({ code })).toBe(true)
    // 연결 끊김·로그인 만료·서버가 바쁨은 기다렸다 다시
    for (const code of ['', undefined, 'PGRST301', 'PGRST002', '57014', '53300', '40001'])
      expect(isRejected({ code })).toBe(false)
    expect(isRejected(new TypeError('Failed to fetch'))).toBe(false)
  })

  it('같은 기록을 다시 저장하면 거절 표시 없이 새 내용으로 바뀐다', () => {
    const list = mergeOp([{ ...ledger('2026-10', 1), rejected: true }], ledger('2026-10', 2))
    expect(list[0].rejected).toBeUndefined()
  })
})

describe('예전 모양으로 남은 프로필 통째 저장 (2027-01-02)', () => {
  it('한 칸씩 나눠서, 새로 고친 칸만 골라 버릴 수 있게 한다', () => {
    localStorage.removeItem(QUEUE_KEY)
    enqueue({
      kind: 'profile',
      key: 'profile',
      hid: 'h1',
      payload: { member1Name: '가', startYear: 2026 },
    })
    migrateLegacyQueue()
    const list = JSON.parse(localStorage.getItem(QUEUE_KEY)!) as PendingOp[]
    expect(list.map((o) => [o.key, o.payload, o.hid])).toEqual([
      ['profile:member1Name', { member1Name: '가' }, 'h1'],
      ['profile:startYear', { startYear: 2026 }, 'h1'],
    ])
    localStorage.removeItem(QUEUE_KEY)
  })
})

describe('다른 가계부의 못 보낸 저장은 보내지 않는다 (보안 점검 5번, 2026-12-08)', () => {
  it('다른 가계부 표시가 붙은 저장은 버리고, 같은 가계부 것만 보낸다', async () => {
    localStorage.removeItem(QUEUE_KEY)
    enqueue({ ...ledger('2026-10', 100), hid: 'h-old' })
    enqueue({ ...ledger('2026-11', 200), hid: 'h1' })
    const sent: string[] = []
    const left = await flushQueue('h1', async (op) => {
      sent.push(op.key)
    })
    expect(sent).toEqual(['ledger:2026-11'])
    expect(left).toBe(0)
  })

  it('로그아웃 때 큐를 비운다', () => {
    enqueue({ ...ledger('2026-10', 100), hid: 'h1' })
    clearQueue()
    expect(pendingCount()).toBe(0)
  })
})
