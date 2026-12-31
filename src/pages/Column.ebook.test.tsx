import { readdirSync, readFileSync } from 'node:fs'
import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const app = vi.hoisted(() => ({ platform: 'web' }))
vi.mock('@capacitor/core', async (original) => {
  const real = await original<typeof import('@capacitor/core')>()
  return { ...real, Capacitor: { ...real.Capacitor, getPlatform: () => app.platform, isNativePlatform: () => false } }
})
import { EbookBanner } from './Column'

afterEach(() => {
  app.platform = 'web'
})

describe('칼럼 책 배너 (2026-12-31 결영: 전자책 링크는 모두 moabuli.com/book)', () => {
  it.each(['web', 'android'])('%s: 책 페이지로 가고 무료라고 하지 않는다', (platform) => {
    app.platform = platform
    render(<EbookBanner />)
    const link = screen.getByRole('link')
    expect(link).toHaveAttribute('href', 'https://moabuli.com/book')
    expect(link).toHaveTextContent('통장 안 합친 신혼부부입니다')
    expect(link).not.toHaveTextContent('무료')
  })
  it('아이폰 앱: 결제 페이지 대신 무료 전자책', () => {
    app.platform = 'ios'
    render(<EbookBanner />)
    const link = screen.getByRole('link')
    expect(link).toHaveAttribute('href', expect.stringContaining('drive.google.com'))
    expect(link).toHaveTextContent('무료 전자책')
  })
  it('칼럼 본문에 예전 무료 전자책 주소·문구가 남아 있지 않다', () => {
    const left = readdirSync('public/columns')
      .filter((f) => f.endsWith('.json'))
      .filter((f) => /1j_ylYjleIsb6Dsvu3LoAzkDEHJixVDJ8|Rt9NzG|무료 전자책/.test(readFileSync(`public/columns/${f}`, 'utf8')))
    expect(left).toEqual([])
  })
})
