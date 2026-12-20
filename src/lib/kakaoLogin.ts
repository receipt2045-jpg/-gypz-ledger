/**
 * 카카오 로그인 (2026-12-18). 웹은 구글처럼 Supabase 리디렉션으로 들어갔다 돌아온다.
 *
 * - 버튼은 Supabase에서 카카오 로그인이 켜져 있을 때만 보인다(/auth/v1/settings의 external.kakao).
 *   켜기 전에 사이트에 올라가도 누르면 오류 나는 버튼이 생기지 않고, 켜면 다시 배포하지 않아도 바로 뜬다.
 * - 아이폰 앱 (2026-12-21): 앱 안 로그인 창에서 카카오 로그인 → moabuli.com/?code=… → 그 화면이 앱 주소
 *   (moabuli://auth?code=…)로 넘김(lib/appReturn.ts) → 앱이 code를 로그인으로 바꾼다.
 *   이 길만 PKCE를 쓴다 — code가 다른 데로 새도 로그인을 시작한 앱의 확인 값이 없으면 쓸 수 없다.
 * - 안드로이드 앱에서는 아직 숨긴다. 앱 웹뷰는 moabuli.com 밖 주소(kauth.kakao.com)를 폰 브라우저로 넘겨서
 *   로그인이 앱이 아니라 브라우저에 남는다. 아이폰과 같은 길을 쓰려면 앱 주소(moabuli://)를 안드로이드 앱에도 등록해야 한다.
 */
import { createClient } from '@supabase/supabase-js'
import { Capacitor, registerPlugin } from '@capacitor/core'
import { App } from '@capacitor/app'
import { Browser } from '@capacitor/browser'
import { APP_RETURN_SCHEME, codeFromAppUrl } from './appReturn'
import { SITE, bundledApp } from './site'
import { isNative } from './native'
import { markOAuthStart, supabase } from './supabase'

let enabled: Promise<boolean> | null = null

/** Supabase에 카카오 로그인이 켜져 있는지 (한 번만 묻는다) */
/**
 * 아이폰의 로그인 전용 창 (ios/App/App/SceneDelegate.swift의 WebAuthPlugin).
 * 앱 주소(moabuli://…)로 돌아오면 창이 저절로 닫히고 그 주소를 돌려준다.
 */
const WebAuth = registerPlugin<{
  start(o: { url: string; scheme: string }): Promise<{ url?: string; cancelled?: boolean }>
}>('WebAuth')

/** 앱 안 로그인 창으로 하는 앱인가 — 지금은 아이폰 앱만 */
const inAppFlow = () => bundledApp() && Capacitor.getPlatform() === 'ios'

export function kakaoLoginEnabled(): Promise<boolean> {
  if (isNative() && !inAppFlow()) return Promise.resolve(false)
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
  if (!url || !key) return Promise.resolve(false)
  enabled ??= fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } })
    .then((r) => (r.ok ? r.json() : null))
    .then((d: { external?: { kakao?: boolean } } | null) => d?.external?.kakao === true)
    .catch(() => {
      enabled = null // 잠깐 끊겼던 거면 다음에 다시 묻는다
      return false
    })
  return enabled
}

const FAILED = '카카오 로그인에 실패했어요. 잠시 후 다시 시도해 주세요.'

/** 앱 안 사파리 화면으로 열고, 앱 주소로 돌아온 code를 기다린다. 창을 닫으면 null */
async function viaBrowser(url: string): Promise<string | null> {
  const handles: { remove: () => Promise<void> }[] = []
  try {
    return await new Promise<string | null>((resolve, reject) => {
      Promise.all([
        App.addListener('appUrlOpen', ({ url }) => {
          const got = codeFromAppUrl(url)
          if (got) resolve(got)
        }),
        // 로그인 창을 그냥 닫았다
        Browser.addListener('browserFinished', () => resolve(null)),
      ])
        .then((hs) => {
          handles.push(...hs)
          return Browser.open({ url })
        })
        .catch(reject)
    })
  } catch (err) {
    console.error('카카오 로그인 창 열기 실패', err)
    return null
  } finally {
    handles.forEach((h) => h.remove().catch(() => {}))
  }
}

/** 아이폰 앱: 앱 안 로그인 창 → 앱 주소로 돌아온 code → 로그인 */
async function loginWithKakaoInApp(): Promise<{ error: string | null }> {
  // 이 로그인 한 번만 쓰는 클라이언트 — PKCE 확인 값을 메모리에만 두고, 평소 로그인 저장소는 건드리지 않는다
  const pkce = createClient(
    import.meta.env.VITE_SUPABASE_URL as string,
    import.meta.env.VITE_SUPABASE_ANON_KEY as string,
    {
      auth: {
        flowType: 'pkce',
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: 'moabuli.app-oauth',
      },
    },
  )
  const { data, error } = await pkce.auth.signInWithOAuth({
    provider: 'kakao',
    // 웹 로그인과 같은 주소 — Supabase에 이미 허용돼 있다
    options: { redirectTo: `${SITE}/`, skipBrowserRedirect: true },
  })
  if (error || !data.url) return { error: error?.message ?? FAILED }

  let code: string | null
  if (Capacitor.isPluginAvailable('WebAuth')) {
    // 로그인 전용 창 — 끝나면 저절로 닫히고 앱으로 돌아온다
    try {
      const back = await WebAuth.start({ url: data.url, scheme: APP_RETURN_SCHEME })
      code = back.url ? codeFromAppUrl(back.url) : null
      if (!back.cancelled && !code) return { error: FAILED }
    } catch (err) {
      console.error('카카오 로그인 창 열기 실패', err)
      return { error: FAILED }
    }
  } else {
    // 로그인 전용 창이 없는 앱: 앱 안 사파리 화면 — 끝나면 "앱으로 돌아가기"를 눌러야 할 수 있다
    code = await viaBrowser(data.url)
  }
  if (!code) return { error: null }
  Browser.close().catch(() => {})

  const { data: done, error: exchangeError } = await pkce.auth.exchangeCodeForSession(code)
  if (exchangeError || !done.session) {
    console.error('카카오 로그인 마무리 실패', exchangeError)
    return { error: FAILED }
  }
  const { error: setError } = await supabase.auth.setSession({
    access_token: done.session.access_token,
    refresh_token: done.session.refresh_token,
  })
  return { error: setError?.message ?? null }
}

export async function loginWithKakao(redirectTo: string): Promise<{ error: string | null }> {
  if (inAppFlow()) return loginWithKakaoInApp()
  // 돌아올 때 주소의 로그인을 받아도 되는지 표시 (supabase.ts acceptUrlSession)
  markOAuthStart()
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'kakao',
    options: { redirectTo },
  })
  return { error: error?.message ?? null }
}
