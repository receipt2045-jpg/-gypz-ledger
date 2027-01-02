import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import Column from './Column'

vi.mock('../lib/supabase', () => ({
  supabase: { rpc: () => Promise.resolve({ data: [], error: null }) },
}))
const app = vi.hoisted(() => ({ platform: 'web' }))
vi.mock('@capacitor/core', async (orig) => {
  const m = await orig<typeof import('@capacitor/core')>()
  return { ...m, Capacitor: { ...m.Capacitor, getPlatform: () => app.platform, isNativePlatform: () => false } }
})

// 줄바꿈용으로 넣은 안 보이는 글자(lib/lineBreak)를 빼고 견준다
const named = (t: string) => ({ name: (n: string) => n.replace(/\u2060/g, '').replace(/\u00a0/g, ' ') === t })

const Where = () => <p data-testid="where">{useLocation().pathname}</p>
const open = (id: number) =>
  render(
    <MemoryRouter initialEntries={[`/column/${id}`]}>
      <Where />
      <Routes>
        <Route path="/column/:id" element={<Column />} />
      </Routes>
    </MemoryRouter>,
  )

beforeEach(() => {
  app.platform = 'web'
  window.scrollTo = vi.fn()
  vi.stubGlobal('fetch', async (u: string) => new Response(readFileSync(`public${u}`, 'utf8')))
})

describe('칼럼 끝 — 많이 묻는 질문 · 이어서 읽기 (2027-01-02)', () => {
  it('질문과 답이 보이고, 이어서 읽기는 진짜 주소가 있는 링크로 그 글을 연다', async () => {
    open(100003)
    expect(await screen.findByRole('heading', named('부부가 통장을 합치면 증여세를 내나요?'))).toBeInTheDocument()
    const box = screen.getByRole('heading', { name: '이어서 읽기' }).closest('section')!
    const link = within(box).getAllByRole('link')[0]
    expect(link).toHaveAttribute('href', '/column/100004/')
    await userEvent.click(link)
    expect(screen.getByTestId('where')).toHaveTextContent('/column/100004')
    expect(await screen.findByRole('heading', named('신혼부부 통장은 몇 개가 필요해요?'))).toBeInTheDocument()
  })

  it('아이폰 앱에서는 결제 버튼이 있는 책 페이지를 이어 주지 않는다', async () => {
    app.platform = 'ios'
    open(100003)
    const box = (await screen.findByRole('heading', { name: '이어서 읽기' })).closest('section')!
    expect(within(box).getAllByRole('link').map((a) => a.getAttribute('href'))).not.toContain('/book/')
  })
})
