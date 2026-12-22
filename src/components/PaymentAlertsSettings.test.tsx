import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import AutoLogSettings from './AutoLogSettings'
import { renderScreen, seedStore } from '../test/renderScreen'
import { useLedgerStore } from '../lib/store'
import { forgetPaymentAlerts } from '../lib/paymentAlerts'

// 안드로이드 앱이 결제 알림을 직접 읽기 (2026-12-23)
const h = vi.hoisted(() => ({
  platform: 'android',
  has: true,
  st: { allowed: false, on: false, apps: ['토스'] as string[] },
  calls: [] as string[],
  issue: vi.fn(async () => `moa_${'a'.repeat(48)}`),
  revoke: vi.fn(async () => {}),
  hasKey: false,
}))
vi.mock('@capacitor/core', async (orig) => ({
  ...(await orig<typeof import('@capacitor/core')>()),
  Capacitor: {
    getPlatform: () => h.platform,
    isPluginAvailable: (n: string) => h.has && n === 'PaymentAlerts',
    isNativePlatform: () => h.platform !== 'web',
  },
  registerPlugin: () => ({
    status: async () => ({ ...h.st }),
    turnOn: async ({ key }: { key: string }) => {
      h.calls.push(`on ${key.length}`)
      h.st.on = true
    },
    turnOff: async () => {
      h.calls.push('off')
      h.st.on = false
    },
    openSettings: async () => void h.calls.push('settings'),
  }),
}))
vi.mock('../lib/autoLog', async (orig) => ({
  ...(await orig<typeof import('../lib/autoLog')>()),
  fetchAutoLogKey: vi.fn(async () => ({ has: h.hasKey })),
  issueAutoLogKey: h.issue,
  revokeAutoLogKey: h.revoke,
}))
vi.mock('../lib/pushNative', async (orig) => ({
  ...(await orig<typeof import('../lib/pushNative')>()),
  askPushPermission: vi.fn(async () => true),
}))

const show = () => {
  seedStore({ memberNo: 2 })
  useLedgerStore.setState({ householdId: 'h1' })
  return renderScreen(<AutoLogSettings />)
}

beforeEach(() => {
  vi.clearAllMocks()
  h.platform = 'android'
  h.has = true
  h.hasKey = false
  h.st = { allowed: false, on: false, apps: ['토스'] }
  h.calls = []
})

describe('설정 → 결제 알림 자동 기록 (안드로이드 앱)', () => {
  it('동의하기 전에는 키도 만들지 않고 폰 설정도 열지 않는다', async () => {
    const { user } = show()
    await user.click(await screen.findByRole('button', { name: '켜기' }))
    expect(screen.getByText('결제 알림을 읽어도 될까요?')).toBeInTheDocument()
    expect(screen.getByText(/앱을 닫아 두었거나 쓰지 않을 때도/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '안 할래요' }))
    expect(h.issue).not.toHaveBeenCalled()
    expect(h.calls).toEqual([])
  })

  it('동의하면 켜고 폰 설정으로 보낸다. 허용하고 돌아오면 켜짐으로 바뀐다', async () => {
    const { user } = show()
    await user.click(await screen.findByRole('button', { name: '켜기' }))
    await user.click(screen.getByRole('button', { name: '동의하고 켜기' }))
    expect(await screen.findByText('한 단계 남았어요')).toBeInTheDocument()
    expect(h.calls).toEqual(['on 52', 'settings'])
    h.st.allowed = true
    fireEvent(document, new Event('visibilitychange'))
    expect(await screen.findByText('켜져 있어요')).toBeInTheDocument()
    expect(screen.getByText('이 폰에서 읽는 앱: 토스')).toBeInTheDocument()
  })

  it('MacroDroid·단축어에 넣은 주소가 있으면 끝난다고 먼저 묻는다', async () => {
    h.hasKey = true
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const { user } = show()
    await user.click(await screen.findByRole('button', { name: '켜기' }))
    await user.click(screen.getByRole('button', { name: '동의하고 켜기' }))
    await waitFor(() => expect(ask).toHaveBeenCalledWith(expect.stringContaining('전용 주소')))
    expect(h.issue).not.toHaveBeenCalled()
    ask.mockRestore()
  })

  it('끄면 폰과 서버 키를 모두 끈다', async () => {
    h.st = { allowed: true, on: true, apps: [] }
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(true)
    const { user } = show()
    await user.click(await screen.findByRole('button', { name: '끄기' }))
    expect(await screen.findByRole('button', { name: '켜기' })).toBeInTheDocument()
    expect(h.calls).toEqual(['off'])
    expect(h.revoke).toHaveBeenCalled()
    ask.mockRestore()
  })

  it('옛 안드로이드 앱·아이폰·웹은 예전 연결 안내 그대로다', async () => {
    h.has = false
    show()
    expect(await screen.findByRole('button', { name: /내 전용 주소 만들기/ })).toBeInTheDocument()
  })

  it('로그아웃하면 이 폰은 더 읽지 않는다. 웹에서는 아무것도 안 한다', async () => {
    h.st.on = true
    await forgetPaymentAlerts()
    expect(h.calls).toEqual(['off'])
    h.platform = 'web'
    h.st.on = true
    await forgetPaymentAlerts()
    expect(h.calls).toEqual(['off'])
  })

  it('동의 화면에 적은 앱이 폰에서 실제로 읽는 앱과 같다', async () => {
    const java = readFileSync(
      join(process.cwd(), 'android/app/src/main/java/moabuli/app/PaymentText.java'),
      'utf-8',
    )
    const names = [...java.matchAll(/m\.put\("[^"]+", "([^"(]+)/g)].map((m) => m[1])
    const { user } = show()
    await user.click(await screen.findByRole('button', { name: '켜기' }))
    const line = screen.getByText(/^읽는 앱:/).textContent!.replace('읽는 앱: ', '')
    expect(line.split(', ')).toEqual(names)
  })
})
