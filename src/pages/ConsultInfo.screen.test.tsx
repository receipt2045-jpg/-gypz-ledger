import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const h = vi.hoisted(() => ({ platform: 'web' }))
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => h.platform } }))

import ConsultInfo from './ConsultInfo'

afterEach(() => {
  h.platform = 'web'
})

const show = () =>
  render(
    <MemoryRouter>
      <ConsultInfo />
    </MemoryRouter>,
  )

describe('상담 안내 — 아이폰 앱은 결제 안내 글도 숨긴다 (2026-12-21, 심사 3.1)', () => {
  it('웹·안드로이드는 결제 버튼과 결제 안내가 그대로 있다', () => {
    show()
    expect(screen.getByText('여기서 결제')).toBeInTheDocument()
    expect(screen.getByText('이미 결제하셨으면 신청서 쓰러 가기')).toBeInTheDocument()
    expect(screen.getAllByText('기본 상담 결제하기').length).toBeGreaterThan(0)
  })

  it('아이폰 앱은 결제라는 말이 화면에 없다', () => {
    h.platform = 'ios'
    const { container } = show()
    expect(screen.queryByText('여기서 결제')).toBeNull()
    expect(screen.queryByText('이미 결제하셨으면 신청서 쓰러 가기')).toBeNull()
    expect(container.textContent).not.toMatch(/결제/)
    // 신청 순서는 신청서부터
    expect(screen.getByText('상담 신청서 작성')).toBeInTheDocument()
    expect(screen.getByText('온라인 상담')).toBeInTheDocument()
  })
})
