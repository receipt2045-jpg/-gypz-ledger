import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  native: false,
  platform: 'web',
  bundled: false,
  listeners: {} as Record<string, (e: { url: string }) => void>,
  open: vi.fn(async (_o: unknown) => {}),
  close: vi.fn(async () => {}),
  remove: vi.fn(async () => {}),
  pkceSignIn: vi.fn(),
  exchange: vi.fn(),
  setSession: vi.fn(),
  webSignIn: vi.fn(),
  markOAuthStart: vi.fn(),
  createClient: vi.fn(),
  webAuth: false,
  webAuthStart: vi.fn(),
}))

vi.mock('./native', () => ({ isNative: () => h.native }))
vi.mock('./site', () => ({ SITE: 'https://moabuli.com', bundledApp: () => h.bundled }))
vi.mock('@capacitor/core', () => ({
  Capacitor: { getPlatform: () => h.platform, isPluginAvailable: () => h.webAuth },
  registerPlugin: () => ({ start: (o: unknown) => h.webAuthStart(o) }),
}))
vi.mock('@capacitor/app', () => ({
  App: {
    addListener: async (name: string, fn: (e: { url: string }) => void) => {
      h.listeners[name] = fn
      return { remove: h.remove }
    },
  },
}))
vi.mock('@capacitor/browser', () => ({
  Browser: {
    addListener: async (name: string, fn: (e: { url: string }) => void) => {
      h.listeners[name] = fn
      return { remove: h.remove }
    },
    open: (o: unknown) => h.open(o),
    close: () => h.close(),
  },
}))
vi.mock('@supabase/supabase-js', () => ({
  createClient: (...a: unknown[]) => {
    h.createClient(...a)
    return { auth: { signInWithOAuth: h.pkceSignIn, exchangeCodeForSession: h.exchange } }
  },
}))
vi.mock('./supabase', () => ({
  markOAuthStart: () => h.markOAuthStart(),
  supabase: { auth: { signInWithOAuth: h.webSignIn, setSession: h.setSession } },
}))

async function load() {
  vi.resetModules()
  return import('./kakaoLogin')
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.unstubAllEnvs()
  vi.stubEnv('VITE_SUPABASE_URL', 'https://x.supabase.co')
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon')
  Object.assign(h, { native: false, platform: 'web', bundled: false, listeners: {}, webAuth: false })
  h.webSignIn.mockResolvedValue({ error: null })
  h.pkceSignIn.mockResolvedValue({ data: { url: 'https://x.supabase.co/auth/v1/authorize?provider=kakao' }, error: null })
  h.exchange.mockResolvedValue({ data: { session: { access_token: 'AT', refresh_token: 'RT' } }, error: null })
  h.setSession.mockResolvedValue({ error: null })
})

const iphoneApp = () => Object.assign(h, { native: true, platform: 'ios', bundled: true })

describe('카카오 로그인 — 웹', () => {
  it('예전처럼 카카오 페이지로 보낸다', async () => {
    const m = await load()
    expect(await m.loginWithKakao('https://moabuli.com/')).toEqual({ error: null })
    expect(h.webSignIn).toHaveBeenCalledWith({ provider: 'kakao', options: { redirectTo: 'https://moabuli.com/' } })
    expect(h.markOAuthStart).toHaveBeenCalled()
    expect(h.open).not.toHaveBeenCalled()
  })
})

describe('카카오 로그인 — 버튼을 보일지', () => {
  it('안드로이드 앱에서는 숨긴다(묻지도 않는다)', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    Object.assign(h, { native: true, platform: 'android', bundled: false })
    expect(await (await load()).kakaoLoginEnabled()).toBe(false)
    expect(fetchSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })
  it('아이폰 앱에서는 Supabase에 켜져 있으면 보인다', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ external: { kakao: true } }), { status: 200 }))
    iphoneApp()
    expect(await (await load()).kakaoLoginEnabled()).toBe(true)
    fetchSpy.mockRestore()
  })
})

describe('카카오 로그인 — 아이폰 앱, 로그인 전용 창 (2026-12-21)', () => {
  it('전용 창이 돌려준 앱 주소의 code로 로그인한다 — 사파리 화면은 열지 않는다', async () => {
    iphoneApp()
    h.webAuth = true
    h.webAuthStart.mockResolvedValue({ url: 'moabuli://auth?code=CODE-9' })
    const m = await load()
    expect(await m.loginWithKakao('ignored')).toEqual({ error: null })
    expect(h.webAuthStart).toHaveBeenCalledWith({
      url: 'https://x.supabase.co/auth/v1/authorize?provider=kakao',
      scheme: 'moabuli',
    })
    expect(h.exchange).toHaveBeenCalledWith('CODE-9')
    expect(h.setSession).toHaveBeenCalledWith({ access_token: 'AT', refresh_token: 'RT' })
    expect(h.open).not.toHaveBeenCalled()
  })

  it('창을 닫으면 오류 없이 끝내고, code 없이 돌아오면 실패로 알린다', async () => {
    iphoneApp()
    h.webAuth = true
    h.webAuthStart.mockResolvedValueOnce({ cancelled: true })
    const m = await load()
    expect(await m.loginWithKakao('ignored')).toEqual({ error: null })
    h.webAuthStart.mockResolvedValueOnce({ url: 'moabuli://auth?error=access_denied' })
    expect((await m.loginWithKakao('ignored')).error).toContain('실패했어요')
    expect(h.exchange).not.toHaveBeenCalled()
  })
})

describe('카카오 로그인 — 아이폰 앱, 전용 창이 없을 때 (사파리 화면)', () => {
  it('앱 안 로그인 창을 열고, 앱 주소로 돌아온 code로 로그인한다', async () => {
    iphoneApp()
    const m = await load()
    const result = m.loginWithKakao('ignored')
    await vi.waitFor(() => expect(h.open).toHaveBeenCalled())
    // PKCE, 평소 로그인 저장소와 따로
    expect(h.createClient.mock.calls[0][2]).toMatchObject({ auth: { flowType: 'pkce', persistSession: false } })
    expect(h.pkceSignIn).toHaveBeenCalledWith({
      provider: 'kakao',
      options: { redirectTo: 'https://moabuli.com/', skipBrowserRedirect: true },
    })
    expect(h.open).toHaveBeenCalledWith({ url: 'https://x.supabase.co/auth/v1/authorize?provider=kakao' })
    // 다른 앱 링크는 무시하고 기다린다
    h.listeners.appUrlOpen({ url: 'https://moabuli.com/column/1' })
    expect(h.exchange).not.toHaveBeenCalled()
    h.listeners.appUrlOpen({ url: 'moabuli://auth?code=CODE-1' })
    expect(await result).toEqual({ error: null })
    expect(h.exchange).toHaveBeenCalledWith('CODE-1')
    expect(h.setSession).toHaveBeenCalledWith({ access_token: 'AT', refresh_token: 'RT' })
    expect(h.close).toHaveBeenCalled()
    expect(h.remove).toHaveBeenCalledTimes(2)
    expect(h.webSignIn).not.toHaveBeenCalled()
  })

  it('로그인 창을 그냥 닫으면 오류 없이 끝낸다', async () => {
    iphoneApp()
    const m = await load()
    const result = m.loginWithKakao('ignored')
    await vi.waitFor(() => expect(h.open).toHaveBeenCalled())
    h.listeners.browserFinished({ url: '' })
    expect(await result).toEqual({ error: null })
    expect(h.exchange).not.toHaveBeenCalled()
    expect(h.setSession).not.toHaveBeenCalled()
  })

  it('code를 로그인으로 못 바꾸면 알려 준다', async () => {
    iphoneApp()
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    h.exchange.mockResolvedValue({ data: { session: null }, error: { message: 'invalid grant' } })
    const m = await load()
    const result = m.loginWithKakao('ignored')
    await vi.waitFor(() => expect(h.open).toHaveBeenCalled())
    h.listeners.appUrlOpen({ url: 'moabuli://auth?code=BAD' })
    expect((await result).error).toContain('실패했어요')
    expect(h.setSession).not.toHaveBeenCalled()
    err.mockRestore()
  })
})
