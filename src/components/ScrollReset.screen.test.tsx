import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HashRouter, Link, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ScrollReset from './ScrollReset'

const up = () => vi.mocked(window.scrollTo).mock.calls.filter(([x, y]) => x === 0 && y === 0).length

function open() {
  window.history.replaceState(null, '', '/#/')
  render(
    <HashRouter>
      <ScrollReset />
      <Link to="/settings">설정</Link>
      <Link to="/?tab=2">분류</Link>
      <Routes>
        <Route path="/" element={<p>홈 화면</p>} />
        <Route path="/settings" element={<p>설정 화면</p>} />
      </Routes>
    </HashRouter>,
  )
  vi.mocked(window.scrollTo).mockClear()
  return userEvent.setup()
}

describe('다른 화면으로 가면 맨 위부터 (2027-01-02 점검)', () => {
  beforeEach(() => vi.mocked(window.scrollTo).mockClear())

  it('메뉴를 누르면 맨 위로, 뒤로 가기는 보던 자리를 건드리지 않는다', async () => {
    const user = open()
    await user.click(screen.getByText('설정'))
    expect(screen.getByText('설정 화면')).toBeInTheDocument()
    expect(up()).toBe(1)
    act(() => window.history.back())
    await waitFor(() => expect(screen.getByText('홈 화면')).toBeInTheDocument())
    expect(up()).toBe(1)
  })

  it('알림처럼 주소의 #만 바꿔서 온 화면도 맨 위부터', async () => {
    open()
    act(() => {
      window.location.hash = '#/settings'
    })
    await waitFor(() => expect(screen.getByText('설정 화면')).toBeInTheDocument())
    expect(up()).toBe(1)
  })

  it('같은 화면에서 분류만 바꾸면 그대로', async () => {
    const user = open()
    await user.click(screen.getByText('분류'))
    expect(up()).toBe(0)
  })
})
