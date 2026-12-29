import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AppInstallButton, AppInstallStrip } from './AppInstall'
import { SideNav } from './TabBar'
import ShareNav from './ShareNav'
import { PLAY_URL } from '../lib/appInstall'
import { renderScreen, seedStore } from '../test/renderScreen'

const h = vi.hoisted(() => ({ native: false, kind: 'android', inApp: null as string | null, open: vi.fn() }))
vi.mock('../lib/native', async (orig) => ({
  ...(await orig<typeof import('../lib/native')>()),
  isNative: () => h.native,
}))
vi.mock('../lib/appInstall', async (orig) => ({
  ...(await orig<typeof import('../lib/appInstall')>()),
  installKind: () => h.kind,
}))
vi.mock('../lib/inAppBrowser', async (orig) => ({
  ...(await orig<typeof import('../lib/inAppBrowser')>()),
  detectInAppBrowser: () => h.inApp,
  openExternally: (...a: unknown[]) => h.open(...a),
}))

beforeEach(() => {
  Object.assign(h, { native: false, kind: 'android', inApp: null })
  h.open.mockReset()
  seedStore({})
})
afterEach(() => localStorage.clear())

describe('앱 받기 버튼 (2026-12-30)', () => {
  it('안드로이드는 플레이 스토어로 간다', () => {
    renderScreen(<AppInstallButton />)
    expect(screen.getByRole('link', { name: '앱 받기' })).toHaveAttribute('href', PLAY_URL)
  })

  it('아이폰은 홈 화면에 추가하는 방법을 보여 주고, 플레이 스토어 이야기는 안 한다', async () => {
    h.kind = 'ios'
    renderScreen(<AppInstallButton />)
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '앱 받기' }))
    const sheet = screen.getByRole('dialog')
    expect(sheet).toHaveTextContent('홈 화면에 추가')
    expect(sheet).not.toHaveTextContent('플레이')
    await userEvent.click(screen.getByRole('button', { name: '확인' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('아이폰 카톡 안에서는 사파리로 먼저 열게 한다', async () => {
    Object.assign(h, { kind: 'ios', inApp: 'kakao' })
    renderScreen(<AppInstallButton />)
    await userEvent.click(screen.getByRole('button', { name: '앱 받기' }))
    await userEvent.click(screen.getByRole('button', { name: '사파리로 열기' }))
    expect(h.open).toHaveBeenCalledWith('kakao')
  })

  it('아이폰 인스타 안에서는 브라우저로 여는 법을 알려 준다', async () => {
    Object.assign(h, { kind: 'ios', inApp: 'instagram' })
    renderScreen(<AppInstallButton />)
    await userEvent.click(screen.getByRole('button', { name: '앱 받기' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('인스타그램')
    expect(screen.queryByRole('button', { name: '사파리로 열기' })).not.toBeInTheDocument()
  })
})

describe('앱 받기 — 보이는 자리', () => {
  it('홈 한 줄은 ✕를 누르면 사라지고 다시 열어도 안 뜬다', async () => {
    const { unmount } = renderScreen(<AppInstallStrip />)
    await userEvent.click(screen.getByRole('button', { name: '앱 안내 닫기' }))
    expect(screen.queryByText('모아불리 앱으로 쓰기')).not.toBeInTheDocument()
    unmount()
    renderScreen(<AppInstallStrip />)
    expect(screen.queryByText('모아불리 앱으로 쓰기')).not.toBeInTheDocument()
  })

  it('MONEY NOTE 위쪽과 PC 왼쪽 메뉴에도 있다', () => {
    renderScreen(
      <>
        <ShareNav active="전체" />
        <SideNav />
      </>,
    )
    expect(screen.getAllByRole('link', { name: '앱 받기' }).length).toBeGreaterThanOrEqual(2)
  })

  it('앱 안에서는 어디에도 없다', () => {
    h.native = true
    renderScreen(
      <>
        <AppInstallStrip />
        <ShareNav active="전체" />
        <SideNav />
      </>,
    )
    expect(screen.queryByText('앱 받기')).not.toBeInTheDocument()
  })
})
