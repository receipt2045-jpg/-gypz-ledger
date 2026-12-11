import { afterEach, describe, expect, it } from 'vitest'
import type { AppData } from '../types'
import { DEFAULT_CATEGORIES } from './constants'
import { clearGuestData, guestRecordCount, guestToHousehold, readGuestData } from './guest'
import { useLedgerStore } from './store'
import { rememberGuest, rememberLogin, startMode } from './preview'

const base = (over: Partial<AppData> = {}): AppData => ({
  profile: { member1Name: '남편', member2Name: '아내', targetNetWorth: 0, startYear: 2026 } as AppData['profile'],
  ledgers: [],
  snapshots: [],
  occasions: [],
  categories: JSON.parse(JSON.stringify(DEFAULT_CATEGORIES)),
  confessions: [],
  aliases: {},
  ...over,
})

describe('로그인 없이 바로 써 보기 (2026-12-12)', () => {
  afterEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    window.location.hash = ''
    useLedgerStore.getState().clear()
  })

  it('처음 화면 — 로그인 없이 쓰던 기기는 그 가계부로, 초대 링크면 로그인', () => {
    expect(startMode()).toBe('preview')
    rememberLogin(true)
    expect(startMode()).toBe('login')
    rememberGuest(true)
    expect(startMode()).toBe('guest')
    window.location.hash = '#/join/ABCD1234'
    expect(startMode()).toBe('login')
  })

  it('적은 건 이 기기에 남고, 다시 열면 이어서 쓴다', () => {
    const st = useLedgerStore.getState()
    st.loadGuest()
    expect(useLedgerStore.getState().confessions).toEqual([])
    useLedgerStore.getState().addConfession({ category: '식비', kind: 'variable', amount: 9_000 })
    expect(guestRecordCount(readGuestData())).toBe(1)

    useLedgerStore.getState().clear() // 로그인 화면으로 가면 화면에서는 지워진다
    expect(guestRecordCount(readGuestData())).toBe(1) // 이 기기엔 남아 있다
    useLedgerStore.getState().loadGuest()
    expect(useLedgerStore.getState().confessions.map((c) => c.amount)).toEqual([9_000])
    clearGuestData()
    expect(readGuestData()).toBeNull()
  })

  it('예시 가계부는 이 기기에 적어 두지 않는다', () => {
    useLedgerStore.getState().loadSample()
    useLedgerStore.getState().addConfession({ category: '식비', kind: 'variable', amount: 1_000 })
    expect(readGuestData()).toBeNull()
  })

  it('옮기기 — 내가 2번이면 1·2를 바꾸고, 우리집에 있는 달은 덮지 않는다', () => {
    const guest = base({
      confessions: [
        { id: 'g1', memberNo: 1, category: '식비', kind: 'variable', amount: 5_000, createdAt: '2026-12-11T03:00:00.000Z' },
      ],
      ledgers: [
        { ym: '2026-11', items: [], closed: false },
        { ym: '2026-12', items: [], closed: false, settledMembers: [1] },
      ],
      snapshots: [
        { ym: '2026-12', items: [{ id: 'a', type: 'cash', name: '통장', amount: 100, owner: '남편' } as never] },
      ],
      occasions: [{ id: 'o1', date: '2026-12-01', category: '가족경조사', title: '돌잔치', amount: 100_000 } as never],
      categories: { ...base().categories, variable: [...base().categories.variable, '골프'] },
      profile: { ...base().profile, monthStartDay: 25 },
    })
    const home = base({
      profile: { ...base().profile, member1Name: '태진', member2Name: '신해' },
      ledgers: [{ ym: '2026-11', items: [], closed: true }],
    })
    const plan = guestToHousehold(guest, home, 2)
    expect(plan.confessions[0].memberNo).toBe(2)
    expect(plan.ledgers.map((l) => l.ym)).toEqual(['2026-12'])
    expect(plan.ledgers[0].settledMembers).toEqual([2])
    expect(plan.snapshots[0].items[0].owner).toBe('신해')
    expect(plan.occasions[0]).not.toHaveProperty('id')
    expect(plan.categories).toEqual([{ group: 'variable', name: '골프' }])
    expect(plan.monthStartDay).toBe(25)
  })
})
