import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import Monthly from './Monthly'
import Yearly from './Yearly'
import { renderScreen, seedStore, TEST_YM } from '../test/renderScreen'
import { useLedgerStore } from '../lib/store'
import { currentYm, shiftYm } from '../lib/format'
import type { BudgetItem, Confession } from '../types'

// 넣어 두는 가계부가 TEST_YM(2026-08) — 오늘도 그 달로 맞춘다. 가계부는 오늘을 기준으로 달을 연다 (2026-12-29)
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 7, 15) })
})
afterEach(() => {
  vi.useRealTimers()
})

const savedOccasions = () => useLedgerStore.getState().occasions

function seedWithLedger() {
  seedStore({
    ledgers: [
      {
        ym: TEST_YM,
        closed: false,
        settledMembers: [],
        items: [
          {
            id: 'a',
            group: 'income',
            category: '주수입',
            member: 2,
            planned: 3_000_000,
            actual: 0,
          },
        ],
      },
    ],
  })
}

describe('가계부 탭 — 비정기 지출 기록', () => {
  it('가계부 탭에서 비정기 지출을 바로 추가할 수 있다', async () => {
    seedWithLedger()
    const { user } = renderScreen(<Monthly />)

    await user.click(screen.getByRole('button', { name: /추가/ }))
    await user.type(screen.getByPlaceholderText(/내용/), '친구 결혼식')
    await user.type(screen.getByPlaceholderText('금액'), '100000')
    await user.click(screen.getByRole('button', { name: '추가하기' }))

    expect(savedOccasions()).toHaveLength(1)
    expect(savedOccasions()[0]).toMatchObject({ title: '친구 결혼식', amount: 100_000 })
  })

  it('요약 칸(2026-11-24 개편) — 고정비 칸을 누르면 고정비 항목이 펼쳐지고, 다시 누르면 접힌다', async () => {
    seedWithLedger()
    const { user } = renderScreen(<Monthly />)
    const tile = screen.getByRole('button', { name: /^고정비 .*자세히$/ })
    expect(tile).toHaveAttribute('aria-expanded', 'false')
    await user.click(tile)
    expect(tile).toHaveAttribute('aria-expanded', 'true')
    // 예산을 아직 안 세운 집 — 펼치면 예산 세우기 안내
    expect(screen.getByText(/얼마 썼는지 보여요/)).toBeInTheDocument()
    await user.click(tile)
    expect(tile).toHaveAttribute('aria-expanded', 'false')
  })

  it('달을 옮긴 뒤 추가하면 보고 있는 그 달로 기록된다', async () => {
    seedWithLedger()
    const { user } = renderScreen(<Monthly />)

    await user.click(screen.getByRole('button', { name: '이전 달' }))
    await user.click(screen.getByRole('button', { name: /추가/ }))
    await user.type(screen.getByPlaceholderText(/내용/), '부모님 생신')
    await user.type(screen.getByPlaceholderText('금액'), '200000')
    await user.click(screen.getByRole('button', { name: '추가하기' }))

    // 폼 기본 날짜가 처음 열었던 달에 머물면, 엉뚱한 달로 저장되고
    // 보는 달 목록에서 사라져 "입력했는데 없어졌어요"가 된다
    const prevYm = shiftYm(TEST_YM, -1)
    expect(savedOccasions()).toHaveLength(1)
    expect(savedOccasions()[0].date.startsWith(prevYm)).toBe(true)
    expect(screen.getByDisplayValue('부모님 생신')).toBeInTheDocument()
  })

  it('보는 달의 비정기 지출만 목록에 보인다', () => {
    seedWithLedger()
    useLedgerStore.setState({
      occasions: [
        {
          id: 'o1',
          date: `${TEST_YM}-10`,
          category: '가족경조사',
          title: '어머니 생신',
          amount: 200_000,
        },
        { id: 'o2', date: '2026-03-05', category: '세금', title: '자동차세', amount: 150_000 },
      ],
    })
    renderScreen(<Monthly />)

    expect(screen.getByDisplayValue('어머니 생신')).toBeInTheDocument()
    expect(screen.queryByDisplayValue('자동차세')).not.toBeInTheDocument()
  })

  it("다른 달 기록은 '올해 전체 보기'로 꺼내서 지울 수 있다", async () => {
    // 실제 신고 상황: 일년치를 몰아 적으면 합계만 뜨고 내역이 안 보였다
    seedWithLedger()
    useLedgerStore.setState({
      occasions: [
        { id: 'o2', date: '2026-03-05', category: '세금', title: '자동차세', amount: 150_000 },
      ],
    })
    const { user } = renderScreen(<Monthly />)

    expect(screen.queryByDisplayValue('자동차세')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /올해 전체 보기/ }))
    expect(screen.getByDisplayValue('자동차세')).toBeInTheDocument()

    await user.click(screen.getByLabelText('삭제'))
    expect(savedOccasions()).toHaveLength(0)
  })

  it('비정기 지출 표 — 칸에서 바로 고친다 (2026-11-26)', async () => {
    seedWithLedger()
    useLedgerStore.setState({
      occasions: [
        { id: 'o2', date: '2026-03-05', category: '세금', title: '자동차세', amount: 150_000 },
      ],
    })
    const { user } = renderScreen(<Monthly />)
    await user.click(screen.getByRole('button', { name: /올해 전체 보기/ }))
    const amount = screen.getByLabelText('자동차세 금액')
    await user.clear(amount)
    await user.type(amount, '180000{Enter}')
    expect(savedOccasions()[0]).toMatchObject({ id: 'o2', title: '자동차세', amount: 180_000 })
    expect(amount).toHaveValue('180,000')
    const title = screen.getByLabelText('자동차세 내용')
    await user.clear(title)
    await user.type(title, '자동차세 1년치{Enter}')
    await user.selectOptions(screen.getByLabelText('자동차세 1년치 종류'), '자동차')
    expect(savedOccasions()[0]).toMatchObject({ title: '자동차세 1년치', category: '자동차' })
  })
})

describe('가계부 탭 — 정산 취소', () => {
  const seedSettled = (settledMembers: (1 | 2)[], closed: boolean) =>
    seedStore({
      memberNo: 2,
      ledgers: [
        {
          ym: TEST_YM,
          closed,
          settledMembers,
          items: [
            {
              id: 'a',
              group: 'income',
              category: '주수입',
              member: 2,
              planned: 3_000_000,
              actual: 3_000_000,
            },
          ],
        },
      ],
    })

  it('혼자만 정산한 경우에도 취소 버튼이 보인다', () => {
    // 예전엔 부부 둘 다 끝낸 달(closed)에만 보여서 되돌릴 방법이 없었다
    seedSettled([2], false)
    renderScreen(<Monthly />)
    expect(screen.getByRole('button', { name: /정산을 잘못했나요/ })).toBeInTheDocument()
  })

  it('정산을 안 했으면 취소 버튼이 없다', () => {
    seedSettled([], false)
    renderScreen(<Monthly />)
    expect(screen.queryByRole('button', { name: /정산을 잘못했나요/ })).not.toBeInTheDocument()
  })

  it('취소하면 내 정산만 풀리고 배우자 것은 남는다', async () => {
    vi.setSystemTime(new Date(2026, 8, 2)) // 8월을 정산하고 9월이 된 뒤
    seedSettled([1, 2], true)
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const { user } = renderScreen(<Monthly />)

    // 부부 둘 다 끝낸 달은 화면이 다음 달로 넘어가 있다 — 그 달로 돌아가야 보인다
    await user.click(screen.getByRole('button', { name: '이전 달' }))
    await user.click(screen.getByRole('button', { name: /정산을 잘못했나요/ }))

    const saved = useLedgerStore.getState().ledgers.find((l) => l.ym === TEST_YM)
    expect(saved?.closed).toBe(false)
    expect(saved?.settledMembers).toEqual([1])
    // 입력한 기록은 그대로
    expect(saved?.items).toHaveLength(1)
  })
})

describe('가계부 탭 — 한 달 통째로 지우기', () => {
  const seedTwoMonths = () =>
    seedStore({
      ledgers: [
        {
          ym: shiftYm(TEST_YM, -1),
          closed: false,
          settledMembers: [],
          items: [
            {
              id: 'p',
              group: 'income',
              category: '주수입',
              member: 2,
              planned: 1_000_000,
              actual: 0,
            },
          ],
        },
        {
          ym: TEST_YM,
          closed: false,
          settledMembers: [],
          items: [
            {
              id: 'a',
              group: 'income',
              category: '주수입',
              member: 2,
              planned: 3_000_000,
              actual: 0,
            },
          ],
        },
      ],
      snapshots: [
        {
          ym: TEST_YM,
          items: [{ id: 's1', kind: 'asset', group: 'cash', name: '통장', amount: 1_000 }],
        },
      ],
    })

  it('그 달의 가계부와 자산이 함께 지워진다', async () => {
    seedTwoMonths()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const { user } = renderScreen(<Monthly />)

    await user.click(screen.getByRole('button', { name: /예산·정산·자산 지우기/ }))

    const s = useLedgerStore.getState()
    expect(s.ledgers.map((l) => l.ym)).toEqual([shiftYm(TEST_YM, -1)])
    expect(s.snapshots).toHaveLength(0)
  })

  it('확인창에서 취소하면 아무것도 안 지워진다', async () => {
    seedTwoMonths()
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    const { user } = renderScreen(<Monthly />)

    await user.click(screen.getByRole('button', { name: /예산·정산·자산 지우기/ }))

    expect(useLedgerStore.getState().ledgers).toHaveLength(2)
  })

  it('저장된 기록이 없는 달에는 버튼이 없다', async () => {
    seedTwoMonths()
    const { user } = renderScreen(<Monthly />)

    // 다음 달은 이전 달에서 만들어 보여줄 뿐, 저장된 기록은 없다
    await user.click(screen.getByRole('button', { name: '다음 달' }))
    expect(screen.queryByRole('button', { name: /예산·정산·자산 지우기/ })).not.toBeInTheDocument()
  })
})

describe('가계부 탭 — 고백 내역 삭제', () => {
  // 가계부를 안 넣고 고백만 넣으므로 화면은 '이번 달'을 편다.
  // TEST_YM(고정 문자열)로 날짜를 만들면 달이 바뀌는 순간 테스트가 깨진다.
  const seedConfessions = () =>
    seedStore({
      memberNo: 2,
      confessions: [
        {
          id: 'c1',
          memberNo: 2,
          category: '식비',
          kind: 'variable',
          amount: 9_000,
          createdAt: `${currentYm()}-10T12:00:00.000Z`,
        },
        {
          id: 'c2',
          memberNo: 1,
          category: '카페/간식',
          kind: 'variable',
          amount: 5_500,
          createdAt: `${currentYm()}-11T12:00:00.000Z`,
        },
      ],
    })

  it('배우자 고백도 지울 수 있다 (대신 적어주니 대신 고칠 수도 있어야 한다)', async () => {
    seedConfessions()
    const { user } = renderScreen(<Monthly />)

    await user.click(screen.getByRole('tab', { name: '목록' }))
    localStorage.removeItem('moabuli.monthly.logView')
    // 둘 다 삭제 버튼
    const buttons = screen.getAllByLabelText('기록 삭제')
    expect(buttons).toHaveLength(2)

    // 배우자 것(c2)을 지운다
    await user.click(buttons[1])
    const left = useLedgerStore.getState().confessions
    expect(left.map((c) => c.id)).toEqual(['c1'])
  })

  it('가계부 탭 소비 기록은 칸에서 바로 금액·메모를 고친다 (2026-11-26 엑셀처럼)', async () => {
    seedConfessions()
    const { user } = renderScreen(<Monthly />)
    await user.click(screen.getByRole('tab', { name: '목록' }))
    localStorage.removeItem('moabuli.monthly.logView')

    const amount = screen.getByLabelText('카페/간식 금액')
    await user.clear(amount)
    await user.type(amount, '6000{Enter}')
    await user.type(screen.getByLabelText('카페/간식 메모'), '설빙{Enter}')

    const c2 = useLedgerStore.getState().confessions.find((c) => c.id === 'c2')!
    expect([c2.amount, c2.note]).toEqual([6_000, '설빙'])
    expect(useLedgerStore.getState().confessions).toHaveLength(2)
  })

  it('소비 기록 엑셀처럼 거르기 — 누가 ▾에서 한 사람만 (2026-11-25)', async () => {
    seedConfessions()
    const { user } = renderScreen(<Monthly />)
    await user.click(screen.getByRole('tab', { name: '목록' }))
    localStorage.removeItem('moabuli.monthly.logView')
    expect(screen.getAllByLabelText('기록 삭제')).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: '종류 거르기' }))
    const pop = screen.getByRole('dialog', { name: '종류 거르기 창' })
    await user.click(within(pop).getByRole('checkbox', { name: '식비' }))
    await user.click(within(pop).getByRole('button', { name: '확인' }))
    expect(screen.getAllByLabelText('기록 삭제')).toHaveLength(1)
    expect(screen.getByLabelText('카페/간식 금액')).toBeInTheDocument()
    expect(screen.getByText(/고른 기록/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '필터 모두 지우기' }))
    expect(screen.getAllByLabelText('기록 삭제')).toHaveLength(2)
  })

  it('데이터 초기화는 고백까지 지운다', () => {
    seedConfessions()
    useLedgerStore.getState().resetData()
    expect(useLedgerStore.getState().confessions).toEqual([])
  })
})

describe('연간 리포트 — 조회 전용 + 연말정산 입구', () => {
  it('연간 리포트엔 비정기 지출 추가 버튼이 없다 (기록은 가계부 탭)', () => {
    seedStore({})
    renderScreen(<Yearly />)
    expect(screen.getByText('비정기 지출')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /추가/ })).not.toBeInTheDocument()
  })

  it('연말정산 미리보기 입구가 연간 리포트 상단에 있다', () => {
    seedStore({})
    renderScreen(<Yearly />)
    expect(screen.getByText(/누구 카드로 쓸까/)).toBeInTheDocument()
  })
})

describe('가계부 탭 — 소비 기록을 남편 · 아내 · 공동으로 나눠 본다', () => {
  const at = (day: number) => `${currentYm()}-${String(day).padStart(2, '0')}T12:00:00.000Z`
  const seed = (withShared: boolean) =>
    seedStore({
      memberNo: 2,
      confessions: [
        {
          id: 'a',
          memberNo: 1,
          category: '식비',
          kind: 'variable',
          amount: 10_000,
          createdAt: at(3),
        },
        {
          id: 'b',
          memberNo: 2,
          category: '카페',
          kind: 'variable',
          amount: 4_000,
          createdAt: at(4),
        },
        ...(withShared
          ? [
              {
                id: 'c',
                memberNo: 2 as const,
                shared: true,
                category: '주거',
                kind: 'fixed' as const,
                amount: 500_000,
                createdAt: at(5),
              },
            ]
          : []),
      ],
    })

  it('공동 기록이 있으면 세 칸 합계가 나온다 — 공동은 적은 사람 합계에 섞이지 않는다', () => {
    seed(true)
    renderScreen(<Monthly />)
    const cell = (name: string) =>
      screen.getByText(name, { selector: 'p' }).parentElement!.textContent
    expect(cell('남편')).toContain('10,000원')
    expect(cell('아내')).toContain('4,000원') // 아내가 적은 공동 50만은 여기 안 들어간다
    expect(cell('공동')).toContain('500,000원')
  })

  it('공동 기록이 없는 달엔 세 칸을 안 띄운다', () => {
    seed(false)
    renderScreen(<Monthly />)
    expect(screen.queryByText('공동', { selector: 'p' })).not.toBeInTheDocument()
  })
})

describe('가계부 탭 — 예산 세우기·정산하기가 먼저 (2026-11-17 의견)', () => {
  it('달 고르는 줄 바로 아래, 한눈에 보기·소비 기록보다 위에', () => {
    seedWithLedger()
    renderScreen(<Monthly />)
    const budget = screen.getByRole('button', { name: /예산 세우기/ })
    const confess = screen.getByRole('button', { name: /오늘의 소비 기록/ })
    expect(budget.compareDocumentPosition(confess) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByRole('button', { name: /정산하기/ })).toBeInTheDocument()
  })
})

describe('이번 달 소비 기록 달력 (2026-11-24)', () => {
  it('날짜 칸에 쓴 돈, 무지출 날엔 하트 — 날짜를 누르면 그날 기록만', async () => {
    const ym = currentYm()
    const m = Number(ym.slice(5, 7))
    seedStore({
      confessions: [
        {
          id: 'n1',
          memberNo: 1,
          category: '무지출',
          kind: 'variable',
          amount: 0,
          createdAt: `${ym}-05T12:00:00.000Z`,
        },
        {
          id: 'n2',
          memberNo: 1,
          category: '식비',
          kind: 'variable',
          amount: 12_000,
          createdAt: `${ym}-11T12:00:00.000Z`,
        },
        {
          id: 'n3',
          memberNo: 2,
          category: '카페/간식',
          kind: 'variable',
          amount: 5_500,
          createdAt: `${ym}-12T12:00:00.000Z`,
        },
      ],
    })
    const { user } = renderScreen(<Monthly />)
    await user.click(screen.getByRole('tab', { name: '달력' }))
    expect(screen.getByRole('button', { name: `${m}월 5일 무지출` })).toBeInTheDocument()
    // 오늘이 11일이면 처음부터 골라져 있다 — 누르면 풀리니 그땐 누르지 않는다
    const day11 = screen.getByRole('button', { name: `${m}월 11일 나간 돈 12,000원` })
    if (day11.getAttribute('aria-pressed') !== 'true') await user.click(day11)
    expect(screen.getAllByLabelText('기록 삭제')).toHaveLength(1)
    localStorage.removeItem('moabuli.monthly.logView')
  })
})

describe('가계부 숫자가 서로 맞는다 (2027-01-01 초보자 검수)', () => {
  const c = (
    id: string,
    kind: Confession['kind'],
    category: string,
    amount: number,
    note?: string,
  ): Confession => ({
    id,
    memberNo: 2,
    kind,
    category,
    amount,
    note,
    createdAt: `${TEST_YM}-05T03:00:00.000Z`,
  })
  const seed = () => {
    const b = (id: string, group: BudgetItem['group'], category: string, planned: number) => ({
      id,
      group,
      category,
      member: 2 as const,
      planned,
      actual: 0,
    })
    seedStore({
      ledgers: [
        {
          ym: TEST_YM,
          closed: false,
          settledMembers: [],
          items: [b('a', 'income', '주수입', 5_000_000), b('b', 'variable', '식비', 1_200_000)],
        },
      ],
      confessions: [
        c('1', 'fixed', '통신', 100_000),
        c('2', 'fixed', '보험', 79_900),
        c('3', 'variable', '식비', 1_500_000),
        c('4', 'variable', '경조사', 200_000, '축의금'),
        c('5', 'variable', '자동차', 70_000, '주유'),
        c('6', 'income', '부수입', 120_000),
        c('7', 'variable', '무지출', 0),
      ],
    })
  }

  it('소비 기록으로만 적은 고정지출도 고정비 칸에 잡힌다', () => {
    seed()
    renderScreen(<Monthly />)
    expect(screen.getByRole('button', { name: '고정비 18만원 자세히' })).toBeInTheDocument()
  })

  it('건수와 금액이 같은 기록을 센다 — 들어온 돈은 따로', () => {
    seed()
    renderScreen(<Monthly />)
    expect(screen.getByText(/쓴 돈 5건 · 1,949,900원/)).toBeInTheDocument()
    expect(screen.getByText(/들어온 돈 1건 · 120,000원/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^소비 기록/ })).toHaveTextContent('5건')
  })

  it('예산대로 쓸 때와 지금까지 쓴 돈으로 남는 돈을 나눠 보여 준다', () => {
    seed()
    renderScreen(<Monthly />)
    expect(screen.getByText('8월 예산대로 쓰면 남는 돈')).toBeInTheDocument()
    // 500만 + 부수입 12만 − 쓴 돈 194만 9,900원
    expect(screen.getByText('3,170,100원')).toBeInTheDocument()
  })

  it('소비 기록에 적은 경조사는 비정기 지출 칸에서 알려 준다 — 주유처럼 늘 쓰는 돈은 빼고', () => {
    seed()
    renderScreen(<Monthly />)
    expect(screen.getByText(/경조사 200,000원/)).toHaveTextContent(/또 적지 않아도 돼요/)
    expect(screen.queryByText(/자동차 70,000원/)).toBeNull()
  })

  it('지난달 가계부엔 집밥 식단을 안 띄운다', async () => {
    seed()
    const { user } = renderScreen(<Monthly />)
    expect(screen.getByText('집밥 식단 달력')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '이전 달' }))
    expect(screen.queryByText('집밥 식단 달력')).toBeNull()
  })
})
