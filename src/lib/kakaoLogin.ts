/**
 * 카카오 로그인 (2026-12-18). 웹은 구글처럼 Supabase 리디렉션으로 들어갔다 돌아온다.
 *
 * - 버튼은 Supabase에서 카카오 로그인이 켜져 있을 때만 보인다(/auth/v1/settings의 external.kakao).
 *   켜기 전에 사이트에 올라가도 누르면 오류 나는 버튼이 생기지 않고, 켜면 다시 배포하지 않아도 바로 뜬다.
 * - 앱(안드로이드)에서는 아직 숨긴다. 앱 웹뷰는 moabuli.com 밖 주소(kauth.kakao.com)를 폰 브라우저로 넘겨서
 *   로그인이 앱이 아니라 브라우저에 남는다. 앱에서 쓰려면 다음 앱 업데이트 때 따로 붙여야 한다.
 */
import { isNative } from './native'
import { markOAuthStart, supabase } from './supabase'

let enabled: Promise<boolean> | null = null

/** Supabase에 카카오 로그인이 켜져 있는지 (한 번만 묻는다) */
export function kakaoLoginEnabled(): Promise<boolean> {
  if (isNative()) return Promise.resolve(false)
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

export async function loginWithKakao(redirectTo: string): Promise<{ error: string | null }> {
  // 돌아올 때 주소의 로그인을 받아도 되는지 표시 (supabase.ts acceptUrlSession)
  markOAuthStart()
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'kakao',
    options: { redirectTo },
  })
  return { error: error?.message ?? null }
}
