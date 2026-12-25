import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import Stocks from './Stocks'
import { renderScreen, seedStore } from '../test/renderScreen'
import { isNameCut } from '../lib/stockDb'

const base = {
  code: '',
  market: 'KR' as const,
  qty: 500,
  price: 34585.62,
  current_price: 32120,
  side: '' as const,
  traded_on: '',
}

vi.mock('../lib/stockDb', async (orig) => ({
  ...(await orig<typeof import('../lib/stockDb')>()),
  readCapture: vi.fn(async () => ({
    screen: 'holdings',
    items: [
      { ...base, name: 'TIGER 미국나스닥1...', confident: true },
      { ...base, name: '또렷한종목', confident: true },
      { ...base, name: '흐린종목', confident: false },
    ],
  })),
}))

describe('주식 캡처 확인 화면의 안내', () => {
  it('이름만 잘렸으면 숫자가 아니라 이름을 보라고 하고, 고치면 사라진다', async () => {
    seedStore({ memberNo: 1 })
    const { user } = renderScreen(<Stocks />)
    await user.click(await screen.findByRole('button', { name: /캡처로 추가/ }))
    await user.upload(
      screen.getByLabelText('증권사 캡처 고르기'),
      new File(['x'], 'a.png', { type: 'image/png' }),
    )
    const name = await screen.findByDisplayValue('TIGER 미국나스닥1...')
    expect(screen.getAllByText(/이름이 잘렸어요/)).toHaveLength(1)
    expect(screen.getAllByText(/흐릿해요/)).toHaveLength(1)

    await user.clear(name)
    await user.type(name, 'TIGER 미국나스닥100')
    expect(screen.queryByText(/이름이 잘렸어요/)).not.toBeInTheDocument()
    expect(screen.getAllByText(/흐릿해요/)).toHaveLength(1)
  })

  it('끝이 줄임표일 때만 잘린 이름으로 본다', () => {
    expect(isNameCut('KODEX 미국나스…')).toBe(true)
    expect(isNameCut('KODEX 미국나스..')).toBe(true)
    expect(isNameCut('TIGER 미국S&P500')).toBe(false)
    expect(isNameCut('Apple Inc.')).toBe(false)
  })
})
