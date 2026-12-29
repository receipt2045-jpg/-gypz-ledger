import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import Home from './Home'
import { renderScreen, seedStore } from '../test/renderScreen'
import { currentYm, formatYmKorean, shiftYm } from '../lib/format'

describe('홈 — 처음 여는 달 (2026-12-29 "왜 첫화면이 8월로 뜨지?")', () => {
  it('마지막 저장이 넉 달 전이어도 이번 달로 열고, 지난달에 갔다가 ▶로 돌아온다', async () => {
    const now = currentYm()
    seedStore({ ledgers: [{ ym: shiftYm(now, -4), items: [], closed: false }] })
    const { user } = renderScreen(<Home />)
    const title = () => screen.getByRole('button', { expanded: false, name: /년 \d+월/ })
    expect(title()).toHaveTextContent(formatYmKorean(now))
    await user.click(screen.getByRole('button', { name: '이전 달' }))
    expect(title()).toHaveTextContent(formatYmKorean(shiftYm(now, -1)))
    await user.click(screen.getByRole('button', { name: '다음 달' }))
    expect(title()).toHaveTextContent(formatYmKorean(now))
  })
})
