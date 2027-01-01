import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import HappyHouse from './HappyHouse'
import JapanBag from './JapanBag'
import { renderScreen, seedStore } from '../test/renderScreen'

beforeEach(() => {
  localStorage.clear()
  seedStore({})
  localStorage.setItem(
    'gypz-fx-rates',
    JSON.stringify({ ts: Date.now(), rates: { KRW: 1, USD: 1375, EUR: 1500, JPY: 8.3 } }),
  )
})

describe('행복주택 소득 계산기', () => {
  it('청년 소득을 넣으면 되는지 나온다', async () => {
    const { user } = renderScreen(<HappyHouse />)
    expect(screen.getByText('4,576,036원 이하')).toBeInTheDocument()
    await user.type(screen.getByLabelText('한 달 소득'), '300')
    expect(screen.getByText('소득 기준 안에 들어요')).toBeInTheDocument()
  })
  it('맞벌이 부부로 바꾸면 기준이 올라가고, 넘으면 알려 준다', async () => {
    const { user } = renderScreen(<HappyHouse />)
    await user.click(screen.getByRole('button', { name: '신혼부부' }))
    await user.click(screen.getByRole('button', { name: '맞벌이' }))
    expect(screen.getByText('7,626,151원 이하')).toBeInTheDocument()
    await user.type(screen.getByLabelText('한 달 소득'), '800')
    expect(screen.getByText('소득 기준을 넘어요')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '가구원 한 명 더하기' }))
    expect(screen.getByText('소득 기준 안에 들어요')).toBeInTheDocument()
  })
  it('접수가 끝나면 안내가 나온다', () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(new Date('2027-01-14T00:00:00+09:00').getTime())
    renderScreen(<HappyHouse />)
    expect(screen.getByRole('alert')).toHaveTextContent('끝났어요')
    now.mockRestore()
  })
})

describe('일본 쇼핑 계산기', () => {
  it('처음 열면 예시 답이 나온다', () => {
    renderScreen(<JapanBag />)
    expect(screen.getByText(/약 5\d만원 아껴요/)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })
  it('비싼 가방이면 세금이 더 나올 수 있다고 알려 준다', async () => {
    const { user } = renderScreen(<JapanBag />)
    const yen = screen.getByLabelText('일본 매장 가격')
    await user.clear(yen)
    await user.type(yen, '400000')
    expect(screen.getByRole('alert')).toHaveTextContent('200만원이 넘는')
  })
  it('한국이 더 싸면 손해라고 나온다', async () => {
    const { user } = renderScreen(<JapanBag />)
    const ko = screen.getByLabelText('한국 판매가')
    await user.clear(ko)
    await user.type(ko, '150')
    expect(screen.getByText(/손해예요/)).toBeInTheDocument()
  })
})
