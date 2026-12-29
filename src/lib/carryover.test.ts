import { describe, expect, it } from 'vitest'
import {
  assetEditYm,
  currentAssets,
  openingYm,
  displayYm,
  effectiveAmount,
  deriveAssetsFromPrevious,
  deriveItemsFromPrevious,
  mergeAssets,
  mergeMemberItems,
  resolveSnapshot,
} from './carryover'
import type { AssetItem, BudgetItem } from '../types'
import { currentYm, shiftYm } from './format'

const item = (
  id: string,
  group: BudgetItem['group'],
  category: string,
  member: 1 | 2,
  planned: number,
): BudgetItem => ({ id, group, category, member, planned, actual: planned })

describe('deriveItemsFromPrevious — 이월 항목 ID', () => {
  // 제보 재현: 수입 스텝에 '부수입'이 두 개(20만/5만) 있는 가구에서
  // 부수입 행이 모든 스텝에 유령처럼 나타나고 X로도 안 지워졌다.
  it('같은 (그룹·카테고리·구성원) 항목이 둘이어도 ID가 겹치지 않아야 한다', () => {
    const prev = [
      item('a', 'income', '부수입', 2, 200_000),
      item('b', 'income', '부수입', 2, 50_000),
    ]
    const next = deriveItemsFromPrevious(prev, '2026-08')
    const ids = next.map((i) => i.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('서로 다른 항목들의 ID도 모두 고유해야 한다', () => {
    const prev = [
      item('a', 'income', '주수입', 1, 3_000_000),
      item('b', 'income', '부수입', 1, 200_000),
      item('c', 'fixed', '보험', 1, 100_000),
      item('d', 'variable', '식비', 1, 500_000),
    ]
    const ids = deriveItemsFromPrevious(prev, '2026-08').map((i) => i.id)
    expect(new Set(ids).size).toBe(4)
  })

  it('이월해도 그룹·카테고리·구성원은 그대로 유지된다', () => {
    const prev = [item('a', 'income', '부수입', 2, 200_000)]
    const [next] = deriveItemsFromPrevious(prev, '2026-08')
    expect(next).toMatchObject({ group: 'income', category: '부수입', member: 2 })
  })
})

describe('mergeMemberItems — 저장용 병합', () => {
  // 제보 재현: X로 지운 항목이 저장에 반영돼야 한다.
  it('내가 지운 항목은 결과에 남지 않는다', () => {
    const base = [
      item('server-1', 'income', '주수입', 2, 3_000_000),
      item('server-2', 'income', '부수입', 2, 200_000),
    ]
    const mine = [item('server-1', 'income', '주수입', 2, 3_000_000)] // 부수입 삭제
    const merged = mergeMemberItems(base, mine, 2)
    expect(merged.map((i) => i.category)).toEqual(['주수입'])
  })

  it('배우자 항목은 내가 지워도 살아남는다', () => {
    const base = [
      item('h1', 'income', '주수입', 1, 4_000_000),
      item('w1', 'income', '부수입', 2, 200_000),
    ]
    const merged = mergeMemberItems(base, [], 2) // 아내가 자기 항목 전부 삭제
    expect(merged).toHaveLength(1)
    expect(merged[0].member).toBe(1)
  })

  it('내 편집본이 서버 값을 이긴다', () => {
    const base = [item('x', 'variable', '식비', 1, 500_000)]
    const mine = [item('x', 'variable', '식비', 1, 777_777)]
    expect(mergeMemberItems(base, mine, 1)[0].planned).toBe(777_777)
  })

  it('내가 새로 추가한 항목도 들어간다', () => {
    const base = [item('x', 'variable', '식비', 1, 500_000)]
    const mine = [...base, item('y', 'variable', '카페', 1, 50_000)]
    expect(mergeMemberItems(base, mine, 1)).toHaveLength(2)
  })
})

describe('mergeAssets — 자산 3-way 병합', () => {
  const asset = (id: string, name: string, amount: number): AssetItem => ({
    id,
    kind: 'asset',
    group: 'cash',
    name,
    amount,
  })

  it('화면을 열어둔 사이 배우자가 추가한 자산을 지운다면 안 된다', () => {
    const baseline = [asset('a', '내 통장', 1_000_000)]
    const server = [...baseline, asset('b', '남편 통장', 500_000)] // 그사이 배우자가 추가
    const mine = [asset('a', '내 통장', 1_200_000)] // 나는 내 것만 고침
    const merged = mergeAssets(server, baseline, mine)
    expect(merged.map((i) => i.name).sort()).toEqual(['남편 통장', '내 통장'])
    expect(merged.find((i) => i.id === 'a')?.amount).toBe(1_200_000)
  })

  it('내가 지운 자산은 사라진다', () => {
    const baseline = [asset('a', '해지한 적금', 0), asset('b', '주거래', 300_000)]
    const merged = mergeAssets(baseline, baseline, [asset('b', '주거래', 300_000)])
    expect(merged.map((i) => i.id)).toEqual(['b'])
  })

  it('내가 새로 넣은 자산은 들어간다', () => {
    const baseline: AssetItem[] = []
    const merged = mergeAssets([], baseline, [asset('new', '청약', 100_000)])
    expect(merged).toHaveLength(1)
  })

  it('내가 지운 것과 배우자가 넣은 것이 동시에 있어도 각각 맞게 처리된다', () => {
    const baseline = [asset('a', '해지', 0)]
    const server = [asset('a', '해지', 0), asset('c', '배우자 신규', 700_000)]
    const merged = mergeAssets(server, baseline, [asset('d', '내 신규', 50_000)])
    expect(merged.map((i) => i.id).sort()).toEqual(['c', 'd'])
  })

  it('서버에 id가 겹친 항목이 있어도 저장할 때마다 불어나지 않는다', () => {
    // 실제 사고: 같은 이름의 계좌 두 개가 같은 id를 받아 저장할 때마다 복제됐다
    const dup = asset('2026-08-미국주식', '미국주식', 13_600_000)
    const server = [dup, { ...dup }, { ...dup }]
    const merged = mergeAssets(server, [dup], [dup])
    expect(merged).toHaveLength(1)
  })
})

describe('deriveAssetsFromPrevious — 이름이 같아도 id가 안 겹친다', () => {
  it('같은 이름의 계좌 두 개가 서로 다른 id를 받는다', () => {
    const prev: AssetItem[] = [
      { id: 'x', kind: 'asset', group: 'stock', name: '미국주식', amount: 1 },
      { id: 'y', kind: 'asset', group: 'stock', name: '미국주식', amount: 2 },
    ]
    const derived = deriveAssetsFromPrevious(prev, '2026-09')
    expect(new Set(derived.map((i) => i.id)).size).toBe(2)
  })
})

describe('resolveSnapshot — 이미 불어난 데이터 정리', () => {
  it('id가 겹친 항목은 읽을 때 하나만 남는다', () => {
    const dup = {
      id: 'same',
      kind: 'asset',
      group: 'stock',
      name: '미국주식',
      amount: 13_600_000,
    } as AssetItem
    const snap = resolveSnapshot(
      [{ ym: '2026-08', items: [dup, { ...dup }, { ...dup }] }],
      '2026-08',
    )
    expect(snap.items).toHaveLength(1)
  })
})

describe('effectiveAmount — 정산한 사람 것은 실제값으로 (제보 2026-09-10·11)', () => {
  const it0 = (planned: number, actual: number) =>
    ({ id: 'x', group: 'fixed', category: '보험', member: 2, planned, actual }) as const

  it('결산 완료면 실제값', () => {
    expect(effectiveAmount(it0(400_000, 600_000), true)).toBe(600_000)
  })

  it('결산 전이라도 실제값이 있으면 실제값 — 정산 중 넣은 항목(planned 0)이 사라지지 않는다', () => {
    expect(effectiveAmount(it0(0, 150_000), false)).toBe(150_000)
    expect(effectiveAmount(it0(400_000, 600_000), false)).toBe(600_000)
  })

  it('결산 전이고 실제값이 없으면 계획값 — 아직 정산 안 한 사람 것', () => {
    expect(effectiveAmount(it0(400_000, 0), false)).toBe(400_000)
  })
})

describe('displayYm', () => {
  it('스냅샷이 없으면 이번 달', () => {
    expect(displayYm([])).toBe(currentYm())
  })
  it('가장 늦은 스냅샷이 이번 달보다 뒤면 그 달', () => {
    const later = shiftYm(currentYm(), 2)
    expect(displayYm([{ ym: later, items: [] }])).toBe(later)
  })
  it('가장 늦은 스냅샷이 이번 달보다 앞이면 이번 달', () => {
    expect(displayYm([{ ym: shiftYm(currentYm(), -3), items: [] }])).toBe(currentYm())
  })
})

describe('assetEditYm — 자산 등록이 고칠 달 (2026-11-17)', () => {
  const now = currentYm()
  const prevYm = shiftYm(now, -1)
  const open = [{ ym: prevYm, items: [], closed: false, settledMembers: [] }]
  const snap = (ym: string) => ({ ym, items: [] })

  it('보통은 정산할 달 — 이번 달은 거기서 이어 온다', () => {
    expect(assetEditYm(open, [snap(prevYm)])).toBe(prevYm)
  })

  it('이번 달이 따로 저장돼 있으면(대출 자동 상환·아이 통장) 자산 탭이 보여 주는 이번 달을', () => {
    expect(assetEditYm(open, [snap(prevYm), snap(now)])).toBe(now)
  })
})

describe('openingYm — 가계부를 열 때 처음 보이는 달 (2026-11-17)', () => {
  const now = '2026-11'
  it('정산 안 한 지난달이 있으면 그 달', () => {
    expect(openingYm([{ ym: '2026-10', items: [], closed: false }], now)).toBe('2026-10')
  })
  it('다음 달 예산을 미리 세웠어도 이번 달부터', () => {
    expect(
      openingYm(
        [
          { ym: '2026-11', items: [], closed: false },
          { ym: '2026-12', items: [], closed: false },
        ],
        now,
      ),
    ).toBe('2026-11')
  })
  it('몇 달 전에 멈춘 집은 이번 달부터 (2026-12-29)', () => {
    expect(openingYm([{ ym: '2026-08', items: [], closed: false }], now)).toBe('2026-11')
    expect(openingYm([{ ym: '2026-08', items: [], closed: true }], now)).toBe('2026-11')
  })
  it('자산은 지금까지처럼 정산할 달에 저장한다', () => {
    const old = shiftYm(currentYm(), -4)
    expect(assetEditYm([{ ym: old, items: [], closed: false }], [])).toBe(old)
  })
  it('이번 달을 일찍 정산해도 이번 달', () => {
    expect(openingYm([{ ym: '2026-11', items: [], closed: true }], now)).toBe('2026-11')
  })
})

describe('이번 달 정산을 끝낸 뒤 넣는 자산 (2026-12-22 초보자 검수)', () => {
  const now = currentYm()
  const next = shiftYm(now, 1)
  const item = (amount: number) => ({
    id: 'a',
    kind: 'asset' as const,
    group: 'cash' as const,
    name: '통장',
    amount,
  })
  const closed = [{ ym: now, items: [], closed: true, settledMembers: [1, 2] as (1 | 2)[] }]

  it('다음 달이 아니라 이번 달에 저장한다', () => {
    expect(assetEditYm(closed, [])).toBe(now)
  })
  it('이미 다음 달로 저장된 집은 이번 달에도 그 자산이 보인다', () => {
    const snaps = [{ ym: next, items: [item(100)] }]
    expect(resolveSnapshot(snaps, now).items[0].amount).toBe(100)
    expect(currentAssets(snaps).items[0].amount).toBe(100)
    expect(assetEditYm(closed, snaps)).toBe(next)
  })
  it('이번 달 자산이 따로 있으면 그 달 기록은 그대로다', () => {
    const snaps = [
      { ym: now, items: [item(50)] },
      { ym: next, items: [item(100)] },
    ]
    expect(resolveSnapshot(snaps, now).items[0].amount).toBe(50)
    expect(currentAssets(snaps).items[0].amount).toBe(100)
  })
})
