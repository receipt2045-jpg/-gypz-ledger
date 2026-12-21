/**
 * Apple로 로그인 (2026-12-20). 아이폰 앱에서만 쓴다 — 구글 로그인이 있는 앱은 Apple 로그인도 있어야 심사를 통과한다(4.8).
 * 아이폰의 Apple 로그인 창 → ID 토큰 → Supabase.
 *
 * 버튼은 Supabase에서 Apple 로그인이 켜져 있을 때만 보인다(/auth/v1/settings의 external.apple) — 카카오와 같은 방식.
 * 켜기 전에 앱이 나가도 누르면 오류 나는 버튼이 생기지 않는다.
 */
import { makeNonce, onIos, socialLogin, userCancelled } from './googleLogin'
import { isNative } from './native'
import { supabase } from './supabase'

let enabled: Promise<boolean> | null = null

export function appleLoginEnabled(): Promise<boolean> {
  if (!isNative() || !onIos()) return Promise.resolve(false)
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
  if (!url || !key) return Promise.resolve(false)
  enabled ??= fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } })
    .then((r) => (r.ok ? r.json() : null))
    .then((d: { external?: { apple?: boolean } } | null) => d?.external?.apple === true)
    .catch(() => {
      enabled = null // 잠깐 끊겼던 거면 다음에 다시 묻는다
      return false
    })
  return enabled
}

export async function loginWithApple(): Promise<{ error: string | null }> {
  let idToken: string | null | undefined
  let nonce: { raw: string; hashed: string }
  try {
    const SocialLogin = await socialLogin()
    nonce = await makeNonce()
    const res = await SocialLogin.login({
      provider: 'apple',
      options: { scopes: ['email', 'name'], nonce: nonce.hashed },
    })
    idToken = (res.result as { idToken?: string | null }).idToken
  } catch (err) {
    // 창을 닫은 것 — 플러그인마다 알리는 방식이 달라 글자로도 본다 (ASAuthorizationError 1001 = canceled)
    if (userCancelled(err) || /cancel|1001/i.test(err instanceof Error ? err.message : String(err)))
      return { error: null }
    console.error('Apple 로그인 실패', err)
    return { error: 'Apple 로그인에 실패했어요. 잠시 후 다시 시도해 주세요.' }
  }
  if (!idToken) return { error: 'Apple 로그인 정보를 받지 못했어요.' }
  const { error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: idToken, nonce: nonce.raw })
  return { error: error?.message ?? null }
}

/**
 * 회원 탈퇴 전 Apple 연결 끊기용 확인 (2026-12-21, 심사 5.1.1(v) — Apple로 가입한 사람이 탈퇴하면 Apple 쪽 연결도 끊어야 한다).
 * 아이폰 앱에서 Apple로 가입한 계정만 Apple 창을 한 번 더 띄워 일회용 코드를 받는다. 서버(delete-account)가 이 코드로 연결을 끊는다.
 *  - 'skip': Apple 계정이 아니거나 아이폰 앱이 아님 — 그냥 탈퇴
 *  - 'cancel': 창을 닫음 — 탈퇴를 멈춘다
 *  - 코드 문자열
 */
export async function appleCodeForDelete(providers: readonly string[] | undefined): Promise<string | 'skip' | 'cancel'> {
  if (!isNative() || !onIos() || !providers?.includes('apple')) return 'skip'
  try {
    const SocialLogin = await socialLogin()
    const res = await SocialLogin.login({ provider: 'apple', options: { scopes: [] } })
    const r = res.result as { accessToken?: { token?: string } | null; authorizationCode?: string }
    // 플러그인 기본 모드에선 accessToken.token 자리에 일회용 코드가 온다
    return r.authorizationCode ?? r.accessToken?.token ?? 'skip'
  } catch (err) {
    if (userCancelled(err) || /cancel|1001/i.test(err instanceof Error ? err.message : String(err))) return 'cancel'
    console.warn('[탈퇴] Apple 확인 실패 — 연결 끊기 없이 탈퇴', err)
    return 'skip'
  }
}
