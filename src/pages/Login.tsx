import { useEffect, useState } from 'react'
import { Wallet } from 'lucide-react'
import InAppBrowserNotice from '../components/InAppBrowserNotice'
import PasswordInput, { hasHangul } from '../components/PasswordInput'
import { supabase } from '../lib/supabase'
import { publicOrigin } from '../lib/site'
import { pendingInvite } from '../lib/invite'
import { stashMarketingChoice } from '../lib/marketing'
import { googleLoginEnabled, loginWithGoogle as googleSignIn } from '../lib/googleLogin'
import { kakaoLoginEnabled, loginWithKakao as kakaoSignIn } from '../lib/kakaoLogin'
import { appleLoginEnabled, loginWithApple as appleSignIn } from '../lib/appleLogin'

// OAuth 로그인·메일 인증 후 돌아올 주소 (배포 주소가 바뀌어도 자동 대응, 앱에 담긴 화면이면 moabuli.com)
const redirectTo = publicOrigin() + import.meta.env.BASE_URL

// Supabase 에러 메시지 → 한국어
function koError(message: string): string {
  // 2026-11-23 제보: 구글로 가입한 뒤 비밀번호를 정했는데 이메일 로그인이 안 됨 — 무엇을 볼지 같이 알려 준다
  if (message.includes('Invalid login credentials'))
    return '이메일 또는 비밀번호가 맞지 않아요. 눈 버튼으로 친 글자를 확인해 보세요(한글 자판·대문자). 구글로 가입했다면 구글로 들어가서 설정 › 계정에서 비밀번호를 먼저 정해야 해요'
  if (message.includes('User already registered'))
    return '이미 가입된 이메일이에요. 로그인해 주세요'
  if (message.includes('Password should be at least')) return '비밀번호는 6자 이상이어야 해요'
  if (message.includes('rate limit') || message.includes('Rate limit'))
    return '요청이 너무 잦아요. 잠시 후 다시 시도해 주세요'
  if (message.includes('Unable to validate email')) return '올바른 이메일 주소가 아니에요'
  return message
}

/**
 * onPreview: 로그인 전 둘러보기(예시 가계부)로 돌아가기 — 없으면 링크를 숨긴다
 * onGuest: 로그인 없이 빈 가계부로 쓰기 (2026-12-12) — guestBack이면 '쓰던 가계부로 돌아가기'
 */
export default function Login({
  onPreview,
  onGuest,
  guestBack,
}: { onPreview?: () => void; onGuest?: () => void; guestBack?: boolean } = {}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [agreed, setAgreed] = useState(false)
  // 마케팅 수신은 '선택'이다 — 필수 동의와 묶으면 안 되고, 기본값도 꺼져 있어야 한다
  const [marketing, setMarketing] = useState(false)
  // 사회적 증거 — 가입한 사람 수 (2026-10-19 가구 수에서 바꿈). RPC 실패 시 null이면 줄 자체를 숨김
  const [members, setMembers] = useState<number | null>(null)
  // 카카오 로그인 — Supabase에서 켜져 있을 때만 버튼을 보인다 (2026-12-18)
  const [kakao, setKakao] = useState(false)
  // Apple 로그인 — 아이폰 앱이고 Supabase에서 켜져 있을 때만 (2026-12-20)
  const [apple, setApple] = useState(false)
  const google = googleLoginEnabled()

  useEffect(() => {
    let alive = true
    kakaoLoginEnabled().then((on) => alive && setKakao(on))
    appleLoginEnabled().then((on) => alive && setApple(on))
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    supabase.rpc('public_member_count').then(({ data, error: err }) => {
      if (!err && typeof data === 'number' && data >= 10) setMembers(data)
    })
  }, [])

  const canSubmit = email.trim() && password.length >= 6 && !busy

  const signIn = async () => {
    if (!canSubmit) return
    setBusy(true)
    setError('')
    const { error: err } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    })
    setBusy(false)
    if (err) setError(koError(err.message))
    // 성공하면 App의 onAuthStateChange가 화면을 전환함
  }

  const resetPassword = async () => {
    const to = email.trim().toLowerCase()
    setError('')
    setNotice('')
    if (!to.includes('@')) {
      setError('위 칸에 가입한 이메일을 먼저 적어 주세요.')
      return
    }
    setBusy(true)
    const { error: err } = await supabase.auth.resetPasswordForEmail(to, { redirectTo })
    setBusy(false)
    if (err) setError(koError(err.message))
    else
      setNotice(
        '비밀번호를 다시 정하는 메일을 보냈어요. 메일의 링크를 누르면 새 비밀번호를 정할 수 있어요. (구글로 가입했다면 구글로 계속하기를 눌러 주세요)',
      )
  }

  const signUp = async () => {
    if (!canSubmit) return
    if (!agreed) {
      setError('개인정보처리방침과 이용약관에 동의해 주세요.')
      return
    }
    setBusy(true)
    setError('')
    setNotice('')
    const now = new Date().toISOString()
    const { data, error: err } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        emailRedirectTo: redirectTo,
        // 받은 시각까지 남긴다 — 나중에 "동의받았다"를 대려면 시각이 있어야 한다
        data: {
          ...(marketing
            ? { marketingOptIn: true, marketingOptInAt: now }
            : { marketingOptIn: false }),
          // 초대 링크로 왔으면 코드도 계정에 — 인증 메일을 다른 브라우저에서 열어도 배우자 가계부로 이어진다
          ...(pendingInvite() ? { invite: pendingInvite() } : {}),
        },
      },
    })
    setBusy(false)
    if (err) {
      setError(koError(err.message))
    } else if (data.user && !data.session) {
      // 이메일 확인이 켜져 있는 경우
      setNotice('확인 메일을 보냈어요. 메일의 링크를 누르면 가입이 완료돼요.')
    }
  }

  const loginWithGoogle = async () => {
    setError('')
    // 구글로 나갔다 돌아오면 화면 상태가 사라진다 — 고른 값을 맡겨 두고 간다
    stashMarketingChoice(marketing)
    const { error: err } = await googleSignIn(redirectTo)
    if (err) setError(koError(err))
    // 웹: 성공하면 구글 로그인 페이지로 리디렉션됨 / 앱: 계정 선택 후 바로 로그인
  }

  const loginWithApple = async () => {
    setError('')
    stashMarketingChoice(marketing)
    const { error: err } = await appleSignIn()
    if (err) setError(koError(err))
  }

  const loginWithKakao = async () => {
    setError('')
    stashMarketingChoice(marketing)
    const { error: err } = await kakaoSignIn(redirectTo)
    if (err) setError(koError(err))
  }

  return (
    <div className="flex min-h-screen justify-center bg-frame">
      <div className="flex min-h-screen w-full max-w-app flex-col justify-center bg-bg px-6 shadow-[0_0_60px_rgba(0,0,0,0.06)]">
        <div className="animate-fade-up">
          <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand/10">
            <Wallet size={30} className="text-brand" />
          </div>
          <h1 className="text-[26px] font-extrabold leading-snug text-ink">모아불리 가계부</h1>
          <p className="mt-2 text-[15px] font-medium leading-relaxed text-sub">
            매달 한 번, 부부가 함께 순자산을 키우는 가계부입니다{'\u00A0'}🤍
          </p>
          {members !== null && (
            <p className="mt-2 text-[13.5px] font-bold text-brand">
              지금 <span className="tnum">{members.toLocaleString('ko-KR')}</span>명이 함께 쓰고
              있어요
            </p>
          )}

          {/* 초대 링크로 온 사람 — 여기서 나가버리지 않게 왜 로그인하는지 알려준다 */}
          {pendingInvite() && (
            <div className="mt-4 rounded-card bg-pink-50 px-4 py-3">
              <p className="text-[14px] font-bold text-pink-600">💌 초대를 받으셨어요</p>
              <p className="mt-0.5 text-[13px] leading-relaxed text-pink-700/80">
                로그인하면 배우자의 가계부로 바로 연결돼요
              </p>
            </div>
          )}

          {/* 가입이 망설여지면 예시부터 (2026-10-23) — 초대받은 사람은 바로 로그인하면 된다 */}
          {onPreview && !pendingInvite() && (
            <button
              onClick={onPreview}
              className="mt-3 text-[13px] font-bold text-brand underline underline-offset-2 active:opacity-60"
            >
              가입 전에 예시 가계부 둘러보기
            </button>
          )}

          {/* 로그인 없이 바로 써 보기 (2026-12-12) — 저장은 로그인해야 된다 */}
          {onGuest && !pendingInvite() && (
            <div className="mt-2">
              <button
                onClick={onGuest}
                className="text-[13px] font-bold text-sub underline underline-offset-2 active:opacity-60"
              >
                {guestBack ? '로그인 없이 쓰던 가계부로 돌아가기' : '로그인 없이 바로 써 보기'}
              </button>
              <p className="mt-0.5 text-[11.5px] text-cap">로그인 전에는 이 기기에만 남아요</p>
            </div>
          )}

          {/* 카톡 안에서 열면 로그인이 매번 풀린다 — 옮기라고 여기서 알려준다 */}
          <div className="mt-5">
            <InAppBrowserNotice />
          </div>

          {/* 카카오 로그인 — 색·심볼은 카카오 디자인 가이드(노란 바탕 #FEE500, 검은 말풍선) */}
          {kakao && (
            <button
              onClick={loginWithKakao}
              className="mt-7 flex h-13 w-full items-center justify-center gap-2.5 rounded-btn bg-[#FEE500] py-3.5 text-[15px] font-bold text-black/85 shadow-card active:brightness-95"
            >
              <KakaoIcon />
              카카오로 계속하기
            </button>
          )}

          {/* Apple 로그인 — 애플 가이드: 검은 바탕 흰 글씨, 다른 로그인 버튼과 같은 크기 */}
          {apple && (
            <button
              onClick={loginWithApple}
              className={`${kakao ? 'mt-2.5' : 'mt-7'} flex h-13 w-full items-center justify-center gap-2.5 rounded-btn bg-black py-3.5 text-[15px] font-bold text-white shadow-card active:opacity-80`}
            >
              <AppleIcon />
              Apple로 계속하기
            </button>
          )}

          {/* 구글 로그인 — 아이폰 앱은 iOS용 ID가 생길 때까지 숨긴다 */}
          {google && (
            <button
              onClick={loginWithGoogle}
              className={`${kakao || apple ? 'mt-2.5' : 'mt-7'} flex h-13 w-full items-center justify-center gap-2.5 rounded-btn border border-line bg-white py-3.5 text-[15px] font-bold text-ink shadow-card active:bg-line`}
            >
              <GoogleIcon />
              구글로 계속하기
            </button>
          )}

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-line" />
            <span className="text-[12px] text-cap">또는 이메일로</span>
            <div className="h-px flex-1 bg-line" />
          </div>

          {/* 이메일 + 비밀번호 */}
          <div className="space-y-2.5">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="이메일 주소"
              autoComplete="email"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              className="w-full rounded-btn border border-line bg-white px-4 py-3.5 text-[15px] text-ink outline-none focus:border-brand placeholder:text-cap"
            />
            <PasswordInput
              value={password}
              onChange={setPassword}
              onEnter={signIn}
              placeholder="비밀번호 (6자 이상)"
              label="비밀번호"
              autoComplete="current-password"
            />
            {hasHangul(password) && (
              <p className="px-1 text-[12.5px] font-semibold text-amber-700">
                비밀번호에 한글이 섞였어요 — 영문 자판으로 바꿔서 쳐 주세요
              </p>
            )}
            <button
              onClick={signIn}
              disabled={!canSubmit}
              className="h-14 w-full rounded-btn bg-brand text-[16px] font-bold text-white shadow-cta active:bg-brand-dark disabled:opacity-40"
            >
              {busy ? '잠시만요…' : '로그인'}
            </button>
            {password.length > 0 && password.length < 6 && (
              <p className="text-[13px] text-cap">비밀번호를 6자 이상 입력하면 버튼이 활성화돼요</p>
            )}
            {error && <p className="text-[13px] text-danger">{error}</p>}
            {notice && <p className="text-[13px] text-brand">{notice}</p>}
            {/* 회원가입 동의 — 버튼보다 위에. 누르고 오류를 본 다음에야 찾았다 (2027-01-02) */}
            <label className="flex items-start gap-2 py-2 text-[12px] leading-relaxed text-sub">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-brand"
              />
              <span>
                회원가입 시{' '}
                <a href="#/legal/privacy" className="text-brand underline">
                  개인정보처리방침
                </a>
                ·{' '}
                <a href="#/legal/terms" className="text-brand underline">
                  이용약관
                </a>
                에 동의합니다. ({[kakao && '카카오', apple && 'Apple', google && '구글'].filter(Boolean).join('·')} 로그인 포함)
              </span>
            </label>
            <button
              onClick={signUp}
              disabled={!canSubmit}
              className="h-12 w-full rounded-btn bg-white text-[14px] font-semibold text-ink shadow-card active:bg-line disabled:opacity-40"
            >
              회원가입
            </button>
            {/* 비밀번호를 잊으면 되찾을 길이 없었다 (2026-11-19 점검) — 메일 링크 → 설정에서 새 비밀번호 */}
            <button
              type="button"
              onClick={resetPassword}
              disabled={busy}
              className="w-full py-1 text-center text-[13px] font-medium text-sub underline-offset-2 active:underline"
            >
              비밀번호를 잊었어요
            </button>
            {/* 마케팅 수신 — 선택. 위 필수 동의와 눈으로도 구분되게 떨어뜨려 둔다.
                안 해도 가입은 그대로 되고, 설정에서 언제든 끌 수 있다. */}
            <label className="flex items-start gap-2 border-t border-line pt-3 text-[12px] leading-relaxed text-sub">
              <input
                type="checkbox"
                checked={marketing}
                onChange={(e) => setMarketing(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-brand"
              />
              <span>
                <b className="font-bold text-cap">(선택)</b> 새 기능·재테크 소식·이벤트 안내를
                이메일로 받아볼게요.
                <br />
                <span className="text-cap">
                  동의하지 않아도 가입할 수 있어요. 설정에서 언제든 끌 수 있어요.
                </span>
              </span>
            </label>
          </div>
        </div>
      </div>
    </div>
  )
}

function AppleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
      <path
        fill="#fff"
        d="M17.05 12.54c-.03-2.75 2.25-4.07 2.35-4.13-1.28-1.87-3.27-2.13-3.98-2.16-1.69-.17-3.3 1-4.16 1-.86 0-2.18-.98-3.59-.95-1.84.03-3.55 1.07-4.5 2.72-1.92 3.33-.49 8.25 1.38 10.95.92 1.32 2 2.8 3.43 2.75 1.38-.06 1.9-.89 3.56-.89 1.66 0 2.13.89 3.58.86 1.48-.03 2.42-1.34 3.32-2.67 1.05-1.53 1.48-3.02 1.5-3.1-.03-.01-2.87-1.1-2.9-4.38zM14.32 4.47c.76-.92 1.27-2.2 1.13-3.47-1.09.04-2.42.73-3.2 1.64-.7.81-1.32 2.11-1.15 3.36 1.22.09 2.46-.62 3.22-1.53z"
      />
    </svg>
  )
}

function KakaoIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
      <path
        fill="#000"
        d="M12 3C6.48 3 2 6.48 2 10.77c0 2.77 1.86 5.2 4.66 6.58l-.95 3.48c-.08.31.27.55.54.37l4.13-2.74c.53.07 1.07.11 1.62.11 5.52 0 10-3.48 10-7.8S17.52 3 12 3z"
      />
    </svg>
  )
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  )
}
