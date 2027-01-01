import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

// supabase 클라이언트를 통째로 가짜로 — 네트워크 없이 RPC 응답만 흉내낸다
const rpc = vi.fn()
const reset = vi.fn()
const signIn = vi.fn()
vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => rpc(...args),
    auth: {
      signInWithPassword: (...args: unknown[]) => signIn(...args),
      signUp: vi.fn(),
      signInWithOAuth: vi.fn(),
      resetPasswordForEmail: (...args: unknown[]) => reset(...args),
    },
  },
}))

// 카카오 로그인은 Supabase 설정을 묻는다 — 네트워크 대신 켜짐/꺼짐만 흉내낸다
const kakaoOn = vi.fn(() => Promise.resolve(false))
const kakaoSignIn = vi.fn((_to: string) => Promise.resolve({ error: null as string | null }))
vi.mock('../lib/kakaoLogin', () => ({
  kakaoLoginEnabled: () => kakaoOn(),
  loginWithKakao: (to: string) => kakaoSignIn(to),
}))

import Login from './Login'

describe('로그인 화면 — 가입한 사람 수 표시', () => {
  beforeEach(() => rpc.mockReset())

  it('사람 수를 받아오면 "N명이 함께 쓰고 있어요"가 보인다', async () => {
    rpc.mockResolvedValue({ data: 7312, error: null })
    render(<Login />)
    await waitFor(() => expect(screen.getByText('7,312')).toBeInTheDocument())
    expect(screen.getByText(/명이 함께 쓰고 있어요/)).toBeInTheDocument()
    expect(rpc).toHaveBeenCalledWith('public_member_count')
  })

  it('10명 미만이면 초라해 보이니 줄 자체를 숨긴다', async () => {
    rpc.mockResolvedValue({ data: 3, error: null })
    render(<Login />)
    await waitFor(() => expect(rpc).toHaveBeenCalled())
    expect(screen.queryByText(/명이 함께 쓰고 있어요/)).not.toBeInTheDocument()
  })

  it('RPC가 실패해도 로그인 화면은 멀쩡하다', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'boom' } })
    render(<Login />)
    await waitFor(() => expect(rpc).toHaveBeenCalled())
    expect(screen.getByText('모아불리 가계부')).toBeInTheDocument()
    expect(screen.queryByText(/명이 함께 쓰고 있어요/)).not.toBeInTheDocument()
  })

  it('예시 가계부로 돌아가는 링크가 있다 (2026-10-23)', async () => {
    rpc.mockResolvedValue({ data: null, error: null })
    const onPreview = vi.fn()
    render(<Login onPreview={onPreview} />)
    screen.getByRole('button', { name: '가입 전에 예시 가계부 둘러보기' }).click()
    expect(onPreview).toHaveBeenCalled()
    await waitFor(() => expect(rpc).toHaveBeenCalled())
  })
})

describe('비밀번호를 잊었어요 (2026-11-19 점검)', () => {
  beforeEach(() => {
    rpc.mockResolvedValue({ data: null, error: null })
    reset.mockReset()
  })

  it('이메일이 없으면 먼저 적으라고 한다', async () => {
    render(<Login />)
    fireEvent.click(screen.getByRole('button', { name: '비밀번호를 잊었어요' }))
    expect(await screen.findByText(/가입한 이메일을 먼저 적어 주세요/)).toBeInTheDocument()
    expect(reset).not.toHaveBeenCalled()
  })

  it('이메일이 있으면 재설정 메일을 보내고 알려 준다', async () => {
    reset.mockResolvedValue({ error: null })
    render(<Login />)
    fireEvent.change(screen.getByPlaceholderText('이메일 주소'), { target: { value: 'a@b.com' } })
    fireEvent.click(screen.getByRole('button', { name: '비밀번호를 잊었어요' }))
    expect(await screen.findByText(/다시 정하는 메일을 보냈어요/)).toBeInTheDocument()
    expect(reset.mock.calls[0][0]).toBe('a@b.com')
  })
})

describe('이메일 로그인 — 비밀번호를 정했는데 안 될 때 (2026-11-23)', () => {
  beforeEach(() => {
    rpc.mockResolvedValue({ data: null, error: null })
    signIn.mockReset()
  })

  it('이메일 첫 글자가 대문자여도 소문자로 보낸다', async () => {
    signIn.mockResolvedValue({ error: null })
    render(<Login />)
    fireEvent.change(screen.getByPlaceholderText('이메일 주소'), {
      target: { value: ' Receipt@Gmail.com ' },
    })
    fireEvent.change(screen.getByLabelText('비밀번호'), { target: { value: 'abc12345' } })
    fireEvent.click(screen.getByRole('button', { name: '로그인' }))
    await waitFor(() => expect(signIn).toHaveBeenCalled())
    expect(signIn.mock.calls[0][0]).toEqual({ email: 'receipt@gmail.com', password: 'abc12345' })
  })

  it('눈 버튼으로 친 비밀번호를 볼 수 있고, 한글이 섞이면 알려 준다', () => {
    render(<Login />)
    const pw = screen.getByLabelText('비밀번호')
    expect(pw).toHaveAttribute('type', 'password')
    fireEvent.click(screen.getByRole('button', { name: '비밀번호 보기' }))
    expect(pw).toHaveAttribute('type', 'text')
    fireEvent.change(pw, { target: { value: 'ㅁㅇ1234' } })
    expect(screen.getByText(/한글이 섞였어요/)).toBeInTheDocument()
  })

  it('틀리면 확인할 것을 같이 알려 준다', async () => {
    signIn.mockResolvedValue({ error: { message: 'Invalid login credentials' } })
    render(<Login />)
    fireEvent.change(screen.getByPlaceholderText('이메일 주소'), { target: { value: 'a@b.com' } })
    fireEvent.change(screen.getByLabelText('비밀번호'), { target: { value: 'abc12345' } })
    fireEvent.click(screen.getByRole('button', { name: '로그인' }))
    expect(await screen.findByText(/설정 › 계정에서 비밀번호를 먼저 정해야/)).toBeInTheDocument()
  })
})

describe('카카오 로그인 (2026-12-18)', () => {
  beforeEach(() => {
    rpc.mockResolvedValue({ data: null, error: null })
    kakaoSignIn.mockClear()
  })

  it('Supabase에서 카카오가 꺼져 있으면 버튼이 없다', async () => {
    kakaoOn.mockResolvedValueOnce(false)
    render(<Login />)
    await waitFor(() => expect(kakaoOn).toHaveBeenCalled())
    expect(screen.queryByRole('button', { name: /카카오로 계속하기/ })).not.toBeInTheDocument()
    expect(screen.getByText(/\(구글 로그인 포함\)/)).toBeInTheDocument()
  })

  it('켜져 있으면 버튼이 보이고, 누르면 카카오 로그인으로 간다', async () => {
    kakaoOn.mockResolvedValueOnce(true)
    render(<Login />)
    const btn = await screen.findByRole('button', { name: /카카오로 계속하기/ })
    expect(screen.getByText(/\(카카오·구글 로그인 포함\)/)).toBeInTheDocument()
    fireEvent.click(btn)
    await waitFor(() => expect(kakaoSignIn).toHaveBeenCalledTimes(1))
  })

  it('카카오 로그인이 실패하면 오류를 보여 준다', async () => {
    kakaoOn.mockResolvedValueOnce(true)
    kakaoSignIn.mockResolvedValueOnce({ error: '카카오 연결 실패' })
    render(<Login />)
    fireEvent.click(await screen.findByRole('button', { name: /카카오로 계속하기/ }))
    expect(await screen.findByText('카카오 연결 실패')).toBeInTheDocument()
  })
})

describe('회원가입 동의는 버튼보다 위에 (2027-01-02 점검)', () => {
  it('필수 동의 → 회원가입 버튼 → 선택 동의 순서다', () => {
    rpc.mockResolvedValue({ data: null, error: null })
    render(<Login />)
    const order = [
      screen.getByRole('checkbox', { name: /개인정보처리방침/ }),
      screen.getByRole('button', { name: '회원가입' }),
      screen.getByRole('checkbox', { name: /선택/ }),
    ]
    for (let i = 1; i < order.length; i++)
      expect(
        order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
  })
})
