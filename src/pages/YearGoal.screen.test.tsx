import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import YearGoal from './YearGoal'
import { renderScreen, seedStore } from '../test/renderScreen'
import { useLedgerStore } from '../lib/store'
import { emptyItem } from '../lib/carryover'
import { goalMonth } from '../lib/yearGoal'
import { currentYm } from '../lib/format'

const item = (group: 'income' | 'saving' | 'variable', category: string, n: number) => ({ ...emptyItem(group, category, 1), planned: n, actual: n })

describe('새해 목표', () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    seedStore({})
  })

  it('적어 둔 기록 → 목표 → 레포트: 예산·로드맵에 들어가고 지난달과 기록은 그대로', async () => {
    const past = { ym: currentYm(), closed: true, items: [item('income', '주수입', 5_000_000), item('saving', '적금', 1_500_000), item('variable', '식비', 600_000)] }
    seedStore({ ledgers: [past], memberNo: 1 })
    const { user } = renderScreen(<YearGoal />)
    await user.click(screen.getByRole('button', { name: /모아불리에 적어둔 기록/ }))
    expect(await screen.findByText('한 달 평균 60만원 썼어요')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '새해 목표 정하기' }))
    expect(screen.getByText('저축률 30% → 31%')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '우리집 레포트 받기' }))
    expect(await screen.findByRole('img', { name: /저축률 30%/ })).toBeInTheDocument()
    const s = useLedgerStore.getState()
    const next = s.ledgers.find((l) => l.ym === goalMonth())!
    expect(next.items.find((i) => i.category === '식비')?.planned).toBe(540_000)
    expect(s.profile.roadmap?.monthlySaving).toBe(1_560_000)
    if (goalMonth() !== currentYm()) expect(s.ledgers.find((l) => l.ym === currentYm())).toEqual(past)
    expect(s.confessions).toEqual([])
  })

  it('카드 파일 → 모르는 가게를 고르면 기억하고 1년 치에 반영', async () => {
    const { user } = renderScreen(<YearGoal />)
    await user.click(screen.getByRole('button', { name: /카드 내역 파일/ }))
    const d = `${currentYm()}-01`
    const csv = `이용일,가맹점명,이용금액\n${d},하늘상사,"70,000"\n${d},하늘상사,"30,000"\n`
    await user.upload(screen.getByLabelText('카드 내역 파일 고르기'), new File([csv], '아내.csv', { type: 'text/csv' }))
    await user.click(await screen.findByRole('button', { name: '2건 분류하기' }))
    await user.selectOptions(await screen.findByLabelText('하늘상사 분류'), 'variable:육아')
    expect(useLedgerStore.getState().aliases).toEqual({ 하늘상사: '육아' })
    await user.click(screen.getByRole('button', { name: '1년 돌아보기' }))
    expect(screen.getByText('육아')).toBeInTheDocument()
    expect(useLedgerStore.getState().confessions).toEqual([])
  })

  it('수입 없이는 저장하지 않는다', async () => {
    seedStore({ ledgers: [{ ym: currentYm(), closed: true, items: [item('variable', '식비', 600_000)] }] })
    const { user } = renderScreen(<YearGoal />)
    await user.click(screen.getByRole('button', { name: /모아불리에 적어둔 기록/ }))
    await user.click(await screen.findByRole('button', { name: '새해 목표 정하기' }))
    await user.click(screen.getByRole('button', { name: '우리집 레포트 받기' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('한 달 수입'))
    expect(useLedgerStore.getState().profile.yearGoals).toBeUndefined()
  })
})
