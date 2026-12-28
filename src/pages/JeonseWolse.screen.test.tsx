import { beforeEach, describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import JeonseWolse from './JeonseWolse'
import { renderScreen, seedStore } from '../test/renderScreen'

describe('전세 vs 월세 계산기', () => {
  beforeEach(() => {
    localStorage.clear()
    seedStore({})
  })

  it('처음 열면 툰 예시(약 94만원)가 보이고 월세가 덜 나간다', () => {
    renderScreen(<JeonseWolse />)
    expect(screen.getAllByText('약 94만원').length).toBeGreaterThan(0)
    expect(screen.getByText('월세가 한 달에 약 14만원 덜 나가요')).toBeInTheDocument()
    // 툰과 같은 한 줄 공식만 — 안 물어본 대출 금액은 안 보인다
    expect(screen.getByText('2억 5,000만원 × 4.5% ÷ 12')).toBeInTheDocument()
    expect(screen.queryByText(/대출 2억원 이자/)).toBeNull()
  })

  it('월세를 110만원으로 바꾸면 전세가 덜 나간다', async () => {
    const { user } = renderScreen(<JeonseWolse />)
    const rent = screen.getByLabelText('월세')
    await user.clear(rent)
    await user.type(rent, '110')
    expect(screen.getByText('전세가 한 달에 약 16만원 덜 나가요')).toBeInTheDocument()
  })

  it('금리는 지우고 소수로 다시 칠 수 있다', async () => {
    const { user } = renderScreen(<JeonseWolse />)
    const rate = screen.getByLabelText('전세대출 금리')
    await user.clear(rate)
    await user.type(rate, '3.05')
    expect(rate).toHaveValue('3.05')
    expect(screen.getAllByText('약 64만원').length).toBeGreaterThan(0)
  })

  it('자세히에서 보증보험·연말정산을 넣으면 양쪽 줄이 늘어난다', async () => {
    const { user } = renderScreen(<JeonseWolse />)
    await user.click(screen.getByRole('button', { name: /더 자세히/ }))
    await user.click(screen.getByRole('button', { name: '아파트' }))
    await user.click(screen.getByRole('button', { name: '5,500만원 이하' }))
    expect(screen.getByText('보증보험료 (연 0.131%)')).toBeInTheDocument()
    expect(screen.getByText('전세대출 소득공제로 줄어드는 세금')).toBeInTheDocument()
    expect(screen.getByText('−136,000원')).toBeInTheDocument()
  })

  it('보증금이 전세금보다 크면 답 대신 안내가 나온다', async () => {
    const { user } = renderScreen(<JeonseWolse />)
    const dep = screen.getByLabelText('월세 보증금')
    await user.clear(dep)
    await user.type(dep, '30000')
    expect(screen.getByRole('alert')).toHaveTextContent('다시 봐 주세요')
    expect(screen.queryByText(/덜 나가요$/)).toBeNull()
  })
})
