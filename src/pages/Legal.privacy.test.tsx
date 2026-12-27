import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import Legal from './Legal'

const html = readFileSync(join(process.cwd(), 'public/privacy.html'), 'utf-8')

describe('개인정보처리방침 — 푸시 알림 (2026-11-04)', () => {
  it('앱 안 방침에 푸시 토큰·FCM 국외 이전·광고 알림 동의·철회가 있다', () => {
    render(
      <MemoryRouter initialEntries={['/legal/privacy']}>
        <Routes>
          <Route path="/legal/:doc" element={<Legal />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByText('시행일 2026-12-27')).toBeInTheDocument()
    const text = document.body.textContent ?? ''
    expect(text).toContain('푸시 토큰')
    expect(text).toContain('Firebase Cloud Messaging')
    expect(text).toContain('(광고)')
    expect(text).toContain('설정 > 알림')
    expect(text).toContain('보낸 알림 기록')
    expect(text).toContain('회원 탈퇴 시까지')
  })

  it('정적 사본(public/privacy.html)도 같이 고쳤다', () => {
    expect(html).toContain('시행일 2026-12-27')
    expect(html).toContain('푸시 토큰')
    expect(html).toContain('Firebase Cloud Messaging')
    expect(html).toContain('(광고)')
    expect(html).toContain('보낸 알림 기록')
    expect(html).toContain('회원 탈퇴 시까지')
  })
})

describe('개인정보처리방침 — 카카오 로그인 (2026-12-18)', () => {
  it('앱 안 방침과 정적 사본 모두 카카오 계정 식별정보를 적었다', () => {
    render(
      <MemoryRouter initialEntries={['/legal/privacy']}>
        <Routes>
          <Route path="/legal/:doc" element={<Legal />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(document.body.textContent).toContain('구글·카카오·Apple 계정 식별정보')
    expect(html).toContain('구글·카카오·Apple 계정 식별정보')
  })
})

describe('개인정보처리방침 — 아이폰 앱 (2026-12-21)', () => {
  it('Apple 로그인과 아이폰 음성 인식(Apple)을 정적 사본에도 적었다', () => {
    expect(html).toContain('구글·카카오·Apple 계정 식별정보')
    expect(html).toContain('안드로이드는 구글, 아이폰은 Apple')
  })
})

describe('개인정보처리방침 — 아이폰 심사 전 보강 (2026-12-21)', () => {
  const must = [
    '캡처로 적기·주식 캡처',
    '결제 알림 자동 기록',
    '결제 자동 기록',
    '주식 일지 사진',
    '내집마련 상담 신청',
    '상담이 끝나고 1년 뒤 파기',
    'Telegram FZ-LLC',
    'Apple 계정과 서비스의 연결도 함께 해제',
    '이용자가 올린 캡처 사진',
  ]
  it('앱 안 방침에 다 있다', () => {
    render(
      <MemoryRouter initialEntries={['/legal/privacy']}>
        <Routes>
          <Route path="/legal/:doc" element={<Legal />} />
        </Routes>
      </MemoryRouter>,
    )
    const text = (document.body.textContent ?? '').replace(/\s+/g, ' ')
    for (const m of must) expect(text).toContain(m)
  })
  it('정적 사본에도 다 있다', () => {
    const flat = html.replace(/\s+/g, ' ')
    for (const m of must) expect(flat).toContain(m)
  })
})

describe('개인정보처리방침 — 안드로이드 앱이 결제 알림을 직접 읽기 (2026-12-23)', () => {
  it('무엇을 읽고 안 읽는지, 끄면 어떻게 되는지를 두 곳에 똑같이 적었다', () => {
    render(
      <MemoryRouter initialEntries={['/legal/privacy']}>
        <Routes>
          <Route path="/legal/:doc" element={<Legal />} />
        </Routes>
      </MemoryRouter>,
    )
    const flat = (s: string) => s.replace(/\s+/g, ' ')
    for (const s of [
      '카드·페이 앱의 결제 알림만 앱이 닫혀 있을 때도 읽어 서버로 보냅니다',
      '카카오톡·문자와 다른 앱의 알림 내용은 읽지 않습니다',
      '바로 멈추고 폰에 남은 것도 지웁니다',
    ]) {
      expect(flat(document.body.textContent ?? '')).toContain(s)
      expect(flat(html)).toContain(s)
    }
  })
})

describe('개인정보처리방침 — 부부 연말회고 (2026-12-27)', () => {
  it('무엇을 저장하고 언제 지우는지를 두 곳에 똑같이 적었다', () => {
    render(
      <MemoryRouter initialEntries={['/legal/privacy']}>
        <Routes>
          <Route path="/legal/:doc" element={<Legal />} />
        </Routes>
      </MemoryRouter>,
    )
    const flat = (s: string) => s.replace(/\s+/g, ' ')
    for (const s of [
      '부부 연말회고(선택): 로그인하지 않아도 이용할 수 있으며, 이용자가 적은 답과 목표만 저장합니다',
      '링크를 가진 사람은 답을 볼 수 있습니다',
      '마지막으로 적은 날부터 60일 뒤 파기',
    ]) {
      expect(flat(document.body.textContent ?? '')).toContain(s)
      expect(flat(html)).toContain(s)
    }
  })
})
