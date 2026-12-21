import { beforeEach, describe, expect, it, vi } from 'vitest'
const native = vi.fn(() => true)
vi.mock('./native', () => ({ isNative: () => native() }))
const platform = vi.fn(() => 'ios')
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => platform() } }))
const signInWithIdToken = vi.fn(async (_o: unknown) => ({ error: null }))
vi.mock('./supabase', () => ({
  markOAuthStart: () => {},
  supabase: { auth: { signInWithIdToken: (o: unknown) => signInWithIdToken(o) } },
}))
const initialize = vi.fn(async (_o: unknown) => {})
const login = vi.fn(async (_o: unknown) => ({ result: { idToken: 'APPLE.TOKEN' } as { idToken: string | null } }))
vi.mock('@capgo/capacitor-social-login', () => ({
  SocialLogin: { initialize: (o: unknown) => initialize(o), login: (o: unknown) => login(o) },
}))
import { appleCodeForDelete, appleLoginEnabled, loginWithApple } from './appleLogin'
import { loginWithGoogle } from './googleLogin'

async function sha256(text: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('')
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.unstubAllEnvs()
  native.mockReturnValue(true)
  platform.mockReturnValue('ios')
})

describe('loginWithApple', () => {
  it('로그인 창에는 nonce의 SHA-256을, Supabase에는 원래 nonce를 넘긴다', async () => {
    expect(await loginWithApple()).toEqual({ error: null })
    const sent = login.mock.calls[0][0] as { provider: string; options: { scopes: string[]; nonce: string } }
    expect(sent.provider).toBe('apple')
    expect(sent.options.scopes).toEqual(['email', 'name'])
    const got = signInWithIdToken.mock.calls[0][0] as { provider: string; token: string; nonce: string }
    expect(got.provider).toBe('apple')
    expect(got.token).toBe('APPLE.TOKEN')
    expect(await sha256(got.nonce)).toBe(sent.options.nonce)
  })

  it('창을 닫으면 오류 없이 끝낸다', async () => {
    login.mockRejectedValueOnce(new Error('The operation couldn’t be completed. (com.apple.AuthenticationServices.AuthorizationError error 1001.)'))
    expect(await loginWithApple()).toEqual({ error: null })
    expect(signInWithIdToken).not.toHaveBeenCalled()
  })

  it('토큰을 못 받으면 알려 준다', async () => {
    login.mockResolvedValueOnce({ result: { idToken: null } })
    expect((await loginWithApple()).error).toContain('받지 못했어요')
  })

  it('버튼은 아이폰 앱에서만 — 안드로이드 앱·웹에서는 묻지도 않는다', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    platform.mockReturnValue('android')
    expect(await appleLoginEnabled()).toBe(false)
    native.mockReturnValue(false)
    platform.mockReturnValue('web')
    expect(await appleLoginEnabled()).toBe(false)
    expect(fetchSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })
})

describe('loginWithGoogle — 아이폰 앱', () => {
  it('iOS 클라이언트 ID가 없으면 준비 중이라고 알린다', async () => {
    vi.stubEnv('VITE_GOOGLE_WEB_CLIENT_ID', 'web-id')
    vi.stubEnv('VITE_GOOGLE_IOS_CLIENT_ID', '')
    expect((await loginWithGoogle('x')).error).toContain('준비 중')
    expect(login).not.toHaveBeenCalled()
  })

  it('nonce를 같이 넘겨 Supabase가 토큰을 받아 주게 한다', async () => {
    vi.stubEnv('VITE_GOOGLE_WEB_CLIENT_ID', 'web-id')
    vi.stubEnv('VITE_GOOGLE_IOS_CLIENT_ID', 'ios-id')
    expect(await loginWithGoogle('x')).toEqual({ error: null })
    const sent = login.mock.calls[0][0] as { provider: string; options: { nonce: string } }
    const got = signInWithIdToken.mock.calls[0][0] as { provider: string; nonce: string }
    expect(sent.provider).toBe('google')
    expect(got.provider).toBe('google')
    expect(await sha256(got.nonce)).toBe(sent.options.nonce)
  })
})

describe('appleCodeForDelete — 탈퇴 전 Apple 연결 끊기용 코드 (2026-12-21)', () => {
  it('Apple로 가입한 아이폰 앱 계정만 Apple 창을 띄워 코드를 받는다', async () => {
    login.mockResolvedValueOnce({ result: { idToken: 'X', accessToken: { token: 'ONE.TIME.CODE' } } as never })
    expect(await appleCodeForDelete(['apple'])).toBe('ONE.TIME.CODE')
    expect((login.mock.calls[0][0] as { provider: string }).provider).toBe('apple')
  })

  it('Apple 계정이 아니거나 아이폰 앱이 아니면 창 없이 넘어간다', async () => {
    expect(await appleCodeForDelete(['email', 'kakao'])).toBe('skip')
    expect(await appleCodeForDelete(undefined)).toBe('skip')
    platform.mockReturnValue('android')
    expect(await appleCodeForDelete(['apple'])).toBe('skip')
    native.mockReturnValue(false)
    platform.mockReturnValue('web')
    expect(await appleCodeForDelete(['apple'])).toBe('skip')
    expect(login).not.toHaveBeenCalled()
  })

  it('창을 닫으면 탈퇴를 멈추고, 다른 오류면 연결 끊기 없이 탈퇴한다', async () => {
    login.mockRejectedValueOnce(new Error('AuthorizationError error 1001'))
    expect(await appleCodeForDelete(['apple'])).toBe('cancel')
    login.mockRejectedValueOnce(new Error('network'))
    expect(await appleCodeForDelete(['apple'])).toBe('skip')
  })
})
