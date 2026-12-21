import { afterEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ platform: 'web' }))
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => h.platform } }))
vi.mock('./native', () => ({ isNative: () => h.platform !== 'web' }))
vi.mock('./supabase', () => ({ markOAuthStart: vi.fn(), supabase: { auth: {} } }))

import { googleLoginEnabled } from './googleLogin'

afterEach(() => {
  h.platform = 'web'
  vi.unstubAllEnvs()
})

describe('구글 버튼을 보여도 되는가 (2026-12-21)', () => {
  it('웹과 안드로이드 앱은 늘 보인다', () => {
    expect(googleLoginEnabled()).toBe(true)
    h.platform = 'android'
    expect(googleLoginEnabled()).toBe(true)
  })

  it('아이폰 앱은 iOS용 ID가 없으면 숨기고, 넣으면 보인다', () => {
    h.platform = 'ios'
    vi.stubEnv('VITE_GOOGLE_IOS_CLIENT_ID', '')
    expect(googleLoginEnabled()).toBe(false)
    vi.stubEnv('VITE_GOOGLE_IOS_CLIENT_ID', 'x.apps.googleusercontent.com')
    expect(googleLoginEnabled()).toBe(true)
  })
})
