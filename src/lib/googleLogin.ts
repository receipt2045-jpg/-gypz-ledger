/**
 * 구글 로그인 (2026-10-31). 앱 웹뷰 안에서는 구글이 웹 로그인 화면을 막는다.
 * 앱은 폰의 구글 계정 선택 창 → ID 토큰 → Supabase, 웹은 예전처럼 리디렉션.
 *
 * 아이폰 앱 (2026-12-20): iOS용 클라이언트 ID(VITE_GOOGLE_IOS_CLIENT_ID)가 따로 있어야 한다.
 * 아이폰의 구글 토큰에는 nonce가 들어가서, 우리가 만든 nonce를 같이 넘겨야 Supabase가 받아 준다.
 */
import { Capacitor } from '@capacitor/core'
import { isNative } from './native'
import { markOAuthStart, supabase } from './supabase'

let ready: Promise<void> | null = null

/** 계정 선택 창을 사용자가 닫았을 때 플러그인이 던지는 오류 (code === 'USER_CANCELLED') */
export const userCancelled = (err: unknown) => (err as { code?: string } | null)?.code === 'USER_CANCELLED'

export const onIos = () => Capacitor.getPlatform() === 'ios'

/**
 * 구글 버튼을 보여도 되는가 (2026-12-21).
 * 아이폰 앱은 iOS용 클라이언트 ID가 들어오기 전까지 숨긴다 — 눌러도 "준비 중"만 나오는 버튼은 심사에서 걸린다.
 * VITE_GOOGLE_IOS_CLIENT_ID를 넣고 다시 빌드하면 저절로 나타난다.
 */
export const googleLoginEnabled = () => !onIos() || !!import.meta.env.VITE_GOOGLE_IOS_CLIENT_ID

/**
 * 한 번 쓰고 버리는 값(nonce). 로그인 창에는 hashed를, Supabase에는 raw를 넘긴다 —
 * Supabase가 토큰 속 값이 raw의 SHA-256인지 확인한다.
 */
export async function makeNonce(): Promise<{ raw: string; hashed: string }> {
  const raw = crypto.randomUUID()
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw))
  const hashed = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
  return { raw, hashed }
}

/** 로그인 플러그인을 준비해서 돌려준다 (구글, 아이폰이면 Apple도). 실패하면 다음에 다시 준비한다 */
export async function socialLogin() {
  // 웹 사용자에게는 플러그인 코드(와 그 부작용)가 로드되지 않도록 앱에서만 불러온다
  const { SocialLogin } = await import('@capgo/capacitor-social-login')
  const webClientId = import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID
  const iOSClientId = import.meta.env.VITE_GOOGLE_IOS_CLIENT_ID
  const config = onIos()
    ? {
        apple: {},
        ...(webClientId && iOSClientId ? { google: { webClientId, iOSClientId, iOSServerClientId: webClientId } } : {}),
      }
    : { google: { webClientId } }
  ready ??= SocialLogin.initialize(config)
  try {
    await ready
  } catch (err) {
    ready = null
    throw err
  }
  return SocialLogin
}

export async function loginWithGoogle(redirectTo: string): Promise<{ error: string | null }> {
  if (!isNative()) {
    // 돌아올 때 주소의 로그인을 받아도 되는지 표시 (supabase.ts acceptUrlSession)
    markOAuthStart()
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo },
    })
    return { error: error?.message ?? null }
  }
  const webClientId = import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID
  if (!webClientId || (onIos() && !import.meta.env.VITE_GOOGLE_IOS_CLIENT_ID))
    return { error: '구글 로그인을 준비 중이에요. 이메일로 로그인해 주세요.' }
  let idToken: string | null | undefined
  let nonce: { raw: string; hashed: string } | null = null
  try {
    const SocialLogin = await socialLogin()
    if (onIos()) nonce = await makeNonce()
    const res = await SocialLogin.login({ provider: 'google', options: nonce ? { nonce: nonce.hashed } : {} })
    idToken = (res.result as { idToken?: string | null }).idToken
  } catch (err) {
    if (userCancelled(err)) return { error: null } // 창을 닫은 것
    console.error('구글 로그인 실패', err)
    return { error: '구글 로그인에 실패했어요. 잠시 후 다시 시도해 주세요.' }
  }
  if (!idToken) return { error: '구글 로그인 정보를 받지 못했어요.' }
  const { error } = await supabase.auth.signInWithIdToken({
    provider: 'google',
    token: idToken,
    ...(nonce ? { nonce: nonce.raw } : {}),
  })
  return { error: error?.message ?? null }
}
