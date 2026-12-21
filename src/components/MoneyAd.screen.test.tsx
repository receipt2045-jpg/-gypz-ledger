import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const h = vi.hoisted(() => ({ platform: 'web' }))
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => h.platform } }))

import MoneyAd from './MoneyAd'
import { ConsultOffer } from './ShareOffer'

afterEach(() => {
  h.platform = 'web'
})

const show = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>)

describe('돈 공부 광고 자리 — 아이폰 앱은 상담 광고를 싣지 않는다 (2026-12-21)', () => {
  it('웹·안드로이드는 상담 광고가 보인다', () => {
    show(<MoneyAd variant="band" />)
    expect(screen.getByText('내집마련 대출·청약·매매 1:1 상담')).toBeInTheDocument()
  })

  it('아이폰 앱은 띠도 네모도 안 보인다', () => {
    h.platform = 'ios'
    const { container } = show(
      <>
        <MoneyAd variant="band" />
        <MoneyAd variant="box" />
      </>,
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('상담 카드 자체는 그대로다 — 숨김은 ShareOffer가 정한다', () => {
    show(<ConsultOffer />)
    expect(screen.getByLabelText('1:1 상담')).toBeInTheDocument()
  })
})
