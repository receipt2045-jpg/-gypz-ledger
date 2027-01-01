import { useEffect, useState } from 'react'
import { Routes, Route, Navigate, useNavigate } from 'react-router-dom'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from './lib/supabase'
import { attachSourceToUser, captureSource } from './lib/source'
import { capturePendingInvite, restoreInviteFromAccount } from './lib/invite'
import { applyMarketingChoice } from './lib/marketing'
import { rememberGuest, rememberLogin, startMode, type StartMode } from './lib/preview'
import { guestRecordCount, readGuestData } from './lib/guest'
import { logStartStep } from './lib/startEvents'
import { getMyMembership, signOutEverywhere, type Membership } from './lib/db'
import { useLedgerStore } from './lib/store'
import AppFrame from './components/AppFrame'
import SyncBanner from './components/SyncBanner'
import PreviewBar, { LOGIN_EVENT, START_LEDGER_EVENT } from './components/PreviewBar'
import GuestBar from './components/GuestBar'
import GuestImportSheet from './components/GuestImportSheet'
import PcShell from './components/PcShell'
import { syncPushToken } from './lib/pushNative'
import { AutoLogRunner } from './components/AutoLogRunner'
import Home from './pages/Home'
import Login from './pages/Login'
import { lazyPage, preloadWhenIdle } from './lib/lazyPage'

// 첫 화면(홈·로그인)만 같이 받고 나머지는 들어갈 때 받는다 (2027-01-02 점검 화면-16)
const RetireCalc = lazyPage(() => import('./pages/RetireCalc'))
const LoanCalc = lazyPage(() => import('./pages/LoanCalc'))
const HomeCostCalc = lazyPage(() => import('./pages/HomeCostCalc'))
const LoanFinderCalc = lazyPage(() => import('./pages/LoanFinderCalc'))
const Monthly = lazyPage(() => import('./pages/Monthly'))
const SideIncome = lazyPage(() => import('./pages/SideIncome'))
const Assets = lazyPage(() => import('./pages/Assets'))
const Stocks = lazyPage(() => import('./pages/Stocks'))
const StockJournal = lazyPage(() => import('./pages/StockJournal'))
const Yearly = lazyPage(() => import('./pages/Yearly'))
const Settings = lazyPage(() => import('./pages/Settings'))
const Checkup = lazyPage(() => import('./pages/Checkup'))
const Budget = lazyPage(() => import('./pages/Budget'))
const AdminConsult = lazyPage(() => import('./pages/AdminConsult'))
const Confess = lazyPage(() => import('./pages/Confess'))
const Info = lazyPage(() => import('./pages/Info'))
const PostDetail = lazyPage(() => import('./pages/PostDetail'))
const InfoArchive = lazyPage(() => import('./pages/InfoArchive'))
const AdminPosts = lazyPage(() => import('./pages/AdminPosts'))
const AdminFeedback = lazyPage(() => import('./pages/AdminFeedback'))
const AdminReports = lazyPage(() => import('./pages/AdminReports'))
const AdminFunnel = lazyPage(() => import('./pages/AdminFunnel'))
const AssetSetup = lazyPage(() => import('./pages/AssetSetup'))
const Report = lazyPage(() => import('./pages/Report'))
const YearEndTax = lazyPage(() => import('./pages/YearEndTax'))
const Onboarding = lazyPage(() => import('./pages/Onboarding'))
const IntroSlides = lazyPage(() => import('./pages/IntroSlides'))
const Roadmap = lazyPage(() => import('./pages/Roadmap'))
const YearGoal = lazyPage(() => import('./pages/YearGoal'))

/**
 * 로그인 직후 계정에 옮겨 둘 것들.
 * 둘 다 로그인 페이지를 거치며 화면에서 사라지는 값이라 localStorage에 맡겨 뒀다가 여기서 옮긴다.
 */
async function onSignedIn(user: User) {
  rememberLogin(true) // 다음에 이 기기로 오면 예시 대신 로그인 화면부터
  await attachSourceToUser(user)
  await applyMarketingChoice(user)
  void syncPushToken(user.id) // 앱에서 알림을 켠 사람만 토큰을 다시 등록 (웹은 아무것도 안 함)
  // 공개 페이지(#/values 등)에서 '로그인'을 눌러 왔으면 그 페이지로 돌려보낸다
  try {
    const back = localStorage.getItem('moabuli.returnTo')
    if (back) {
      localStorage.removeItem('moabuli.returnTo')
      if (/^\/[a-z-]+$/.test(back)) window.location.hash = '#' + back
    }
  } catch {
    /* 못 읽으면 홈 그대로 */
  }
}

/**
 * 개발 전용: 로그인 없이 샘플 데이터로 앱 전체를 띄운다 (`?sample=1`).
 * 화면을 하나하나 눌러보며 검토할 때 쓴다. 배포본(PROD)에서는 이 분기가 사라진다 —
 * householdId가 null이라 서버 호출도 전부 건너뛴다.
 */
function DevSample() {
  const loadSample = useLedgerStore((s) => s.loadSample)
  const status = useLedgerStore((s) => s.status)
  useEffect(() => {
    loadSample()
  }, [loadSample])
  if (status !== 'ready') return <Splash message="샘플 불러오는 중…" />
  return <AppRoutes />
}

/**
 * 로그인 전 둘러보기 (2026-10-23, 결영이네 요청: "예시 화면 먼저 보여주고 쓰고 싶게 만든 다음,
 * 우리 부부 걸 쓰려면 회원가입"). 예시 데이터로 앱 전체를 띄우고 맨 위에 가입 안내 바를 붙인다.
 * householdId가 null이라 눌러서 적은 것은 서버에 안 간다.
 */
function Preview({ onLogin, onGuest }: { onLogin: () => void; onGuest: () => void }) {
  const loadSample = useLedgerStore((s) => s.loadSample)
  const clear = useLedgerStore((s) => s.clear)
  const status = useLedgerStore((s) => s.status)
  useEffect(() => {
    loadSample()
    logStartStep('preview') // 어디서 그만두는지 세기 (supabase/start-funnel.sql)
    return () => clear() // 가입·로그인하면 예시를 지우고 우리집 것을 불러온다
  }, [loadSample, clear])
  // 화면 안 '우리 부부 가계부 만들기' 버튼(연말정산 맨 아래 등) — 가입 화면 말고 바로 눌러 볼 수 있게
  // 로그인 없이 쓰기로 홈에서 시작한다 (2026-12-14 결영)
  const navigate = useNavigate()
  useEffect(() => {
    const start = () => {
      navigate('/')
      onGuest()
    }
    window.addEventListener(START_LEDGER_EVENT, start)
    return () => window.removeEventListener(START_LEDGER_EVENT, start)
  }, [navigate, onGuest])
  if (status !== 'ready') return <Splash message="예시 가계부 불러오는 중…" />
  return (
    <>
      {/* 안내 바는 화면 흐름 맨 위에 둔다 — 떠 있으면 정산·자산 등록의 뒤로가기·진행 막대를 덮었다 (2026-11-19 점검) */}
      <PreviewBar onStart={onLogin} onLogin={onLogin} onGuest={onGuest} />
      <AppRoutes />
    </>
  )
}

/**
 * 로그인 없이 바로 써 보기 (2026-12-12, 결영이네: "로그인 안 해도 쓸 수 있게, 대신 저장은 로그인해야 된다는 안내").
 * 빈 가계부로 시작하고, 적은 건 이 기기에만 둔다(lib/guest). 로그인하면 우리집 가계부로 옮길지 묻는다.
 */
function Guest({ onLogin, onPreview }: { onLogin: () => void; onPreview: () => void }) {
  const loadGuest = useLedgerStore((s) => s.loadGuest)
  const clear = useLedgerStore((s) => s.clear)
  const status = useLedgerStore((s) => s.status)
  useEffect(() => {
    loadGuest()
    logStartStep('guest_start')
    return () => clear() // 적은 건 이 기기에 남아 있다 — 로그인하면 옮기기 안내에서 꺼낸다
  }, [loadGuest, clear])
  useEffect(() => {
    window.addEventListener(LOGIN_EVENT, onLogin)
    return () => window.removeEventListener(LOGIN_EVENT, onLogin)
  }, [onLogin])
  if (status !== 'ready') return <Splash message="가계부 여는 중…" />
  return (
    <>
      <GuestBar onLogin={onLogin} onPreview={onPreview} />
      <AppRoutes />
    </>
  )
}

export default function AuthGate() {
  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const devSample = import.meta.env.DEV && new URLSearchParams(window.location.search).has('sample')
  // 처음 온 사람은 예시부터, 초대 링크·가입해 본 기기는 로그인부터, 로그인 없이 쓰던 기기는 그 가계부로
  const [mode, setMode] = useState<StartMode>(startMode)

  useEffect(() => {
    // 샘플 모드에선 로그인 상태를 보지 않는다 — 안 보면 onAuthStateChange가 clear()로 샘플을 지운다
    if (devSample) return
    captureSource() // 나눔 링크(?src=)로 왔으면 채널을 기억해 둔다
    capturePendingInvite() // 초대 링크(#/join/CODE)면 코드를 챙긴다 — 로그인하면 해시가 날아간다
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setAuthReady(true)
      if (data.session) void onSignedIn(data.session.user)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s)
      if (s) void onSignedIn(s.user)
      // 로그아웃 상태로 시작할 때도 이 이벤트가 온다 — 둘러보기 예시·로그인 없이 쓰는 가계부까지 지우면 안 된다
      const st = useLedgerStore.getState()
      if (!s && !st.sample && !st.guest) st.clear()
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  if (devSample) return <DevSample />
  if (!authReady) return <Splash message="로그인 확인 중…" />
  if (!session) {
    const toLogin = () => {
      rememberLogin(true)
      setMode('login')
      window.scrollTo(0, 0)
    }
    const toPreview = () => {
      rememberLogin(false)
      rememberGuest(false) // 적어 둔 건 지우지 않는다 — '로그인 없이 쓰던 가계부'로 돌아올 수 있다
      setMode('preview')
      window.scrollTo(0, 0)
    }
    const toGuest = () => {
      rememberGuest(true)
      setMode('guest')
      window.scrollTo(0, 0)
    }
    if (mode === 'guest') return <Guest onLogin={toLogin} onPreview={toPreview} />
    if (mode === 'preview') return <Preview onLogin={toLogin} onGuest={toGuest} />
    return (
      <Login
        onPreview={toPreview}
        onGuest={toGuest}
        guestBack={guestRecordCount(readGuestData()) > 0}
      />
    )
  }
  // key로 사용자 전환 시 게이트 상태 초기화
  return <AuthedFlow key={session.user.id} user={session.user} />
}

/** 로그인 직후: 최초 1회 온보딩 → (선택) 샘플 둘러보기 → 가구 연결 */
function AuthedFlow({ user }: { user: User }) {
  // 가입할 때 계정에 적어 둔 초대 코드 — 가계부 연결 화면보다 먼저 꺼내 둔다
  useState(() => restoreInviteFromAccount(user.user_metadata))
  // 온보딩 여부는 계정 플래그(user_metadata)로 저장 → 기기가 바뀌어도 반복 노출 없음
  const [intro, setIntro] = useState(() => !user.user_metadata?.onboarded)
  const [sampleMode, setSampleMode] = useState(false)
  const loadSample = useLedgerStore((s) => s.loadSample)
  const clear = useLedgerStore((s) => s.clear)

  const finishIntro = (sample: boolean) => {
    setIntro(false)
    supabase.auth.updateUser({ data: { onboarded: true } }).catch(console.error)
    if (sample) {
      loadSample()
      setSampleMode(true)
    }
  }

  // 샘플을 보다가 화면 안 '우리 부부 가계부 만들기'를 누르면 아래 안내 바의 '내 가계부 시작하기'와 같게
  useEffect(() => {
    if (!sampleMode) return
    const start = () => {
      clear()
      setSampleMode(false)
    }
    window.addEventListener(START_LEDGER_EVENT, start)
    return () => window.removeEventListener(START_LEDGER_EVENT, start)
  }, [sampleMode, clear])

  if (intro)
    return <IntroSlides onStart={() => finishIntro(false)} onSample={() => finishIntro(true)} />

  if (sampleMode)
    return (
      <>
        <AppRoutes />
        {/* 샘플 모드 안내 바 (DB 저장 없음) */}
        <div className="fixed left-1/2 top-0 z-50 w-full max-w-app -translate-x-1/2 px-3 pt-2">
          <div className="flex items-center justify-between gap-2 rounded-card bg-ink px-4 py-2.5 text-white shadow-lg">
            <span className="text-[13px] font-medium">샘플 데이터를 보는 중이에요</span>
            <button
              onClick={() => {
                clear()
                setSampleMode(false)
              }}
              className="shrink-0 rounded-full bg-brand px-3 py-1.5 text-[12px] font-bold text-white active:bg-brand-dark"
            >
              내 가계부 시작하기
            </button>
          </div>
        </div>
      </>
    )

  return <HouseholdGate />
}

/** 매일 쓰는 화면 — 첫 화면이 뜬 뒤 미리 받아 둔다 */
const DAILY = [Confess, Monthly, Info, Settings, SideIncome, Assets, Checkup, Budget]

function AppRoutes() {
  useEffect(() => preloadWhenIdle(DAILY), [])
  return (
    <>
      <SyncBanner />
      {/* 결제 알림 바로 적기 (2026-12-20) */}
      <AutoLogRunner />
      <Routes>
        <Route element={<AppFrame />}>
          <Route path="/" element={<Home />} />
          <Route path="/info" element={<Info />} />
          <Route path="/info/archive" element={<InfoArchive />} />
          {/* 돈 공부 계산기 (2026-10-07) */}
          <Route path="/calc/retire" element={<RetireCalc />} />
          <Route path="/calc/loan" element={<LoanCalc />} />
          <Route path="/calc/home-cost" element={<HomeCostCalc />} />
          <Route path="/calc/home-loan" element={<LoanFinderCalc />} />
          <Route path="/info/:id" element={<PostDetail />} />
          {/* 옛 탭 주소(2026-09-30 개편 전) — 홈 화면 바로가기·링크가 깨지지 않게 */}
          <Route path="/board" element={<Navigate to="/info" replace />} />
          <Route path="/monthly" element={<Monthly />} />
          <Route path="/side" element={<SideIncome />} />
          <Route path="/assets" element={<Assets />} />
          {/* 주식 일지 (2026-10-25) — 자산 탭 주식 칸에서 들어온다 */}
          <Route path="/stocks" element={<Stocks />} />
          <Route path="/stocks/:id" element={<StockJournal />} />
          <Route path="/yearly" element={<Yearly />} />
          <Route path="/settings" element={<Settings />} />
        </Route>
        <Route path="/admin/feedback" element={<AdminFeedback />} />
        <Route path="/admin/posts" element={<AdminPosts />} />
        <Route path="/admin/reports" element={<AdminReports />} />
        <Route path="/admin/consult" element={<AdminConsult />} />
        <Route path="/admin/funnel" element={<AdminFunnel />} />
        <Route path="/checkup" element={<Checkup />} />
        <Route path="/budget" element={<Budget />} />
        <Route path="/confess" element={<Confess />} />
        <Route path="/asset-setup" element={<AssetSetup />} />
        <Route path="/year-end-tax" element={<YearEndTax />} />
        {/* 자산 로드맵 (2026-10-05 다시) — 탭 밖, 설정·홈 목표 카드에서 들어온다 */}
        <Route path="/roadmap" element={<Roadmap />} />
        <Route path="/report" element={<Report />} />
        {/* 새해 목표·저축 레포트 (2026-12-24) — 홈 카드에서만 들어온다 */}
        <Route path="/year-goal" element={<PcShell active="/"><YearGoal /></PcShell>} />
        {/* 없는 주소면 빈 화면이 나왔다 — 홈으로 (사용성 점검 3순위, 2026-12-08) */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  )
}

/** 로그인 후: 가구 연결 확인 → 데이터 로드 → 앱 본체 */
function HouseholdGate() {
  const [membership, setMembership] = useState<Membership | null>(null)
  const [checked, setChecked] = useState(false)
  const [loadError, setLoadError] = useState('')
  const init = useLedgerStore((s) => s.init)
  const status = useLedgerStore((s) => s.status)

  useEffect(() => {
    getMyMembership()
      .then((m) => {
        setMembership(m)
        setChecked(true)
      })
      .catch((err) => {
        console.error(err)
        setLoadError(
          '데이터베이스에 연결하지 못했어요. Supabase에 스키마(SQL)를 실행했는지 확인해 주세요.',
        )
        setChecked(true)
      })
  }, [])

  useEffect(() => {
    if (membership) init(membership)
  }, [membership, init])

  if (loadError) return <Splash message={loadError} error />
  if (!checked) return <Splash message="가계부 연결 확인 중…" />
  if (!membership) return <Onboarding onDone={setMembership} />
  if (status === 'error')
    return <Splash message="데이터를 불러오지 못했어요. 새로고침해 주세요." error />
  if (status !== 'ready') return <Splash message="데이터 불러오는 중…" />

  return (
    <>
      <AppRoutes />
      {/* 로그인 전에 적어 둔 게 있으면 우리집 가계부로 옮길지 (2026-12-12) */}
      <GuestImportSheet />
    </>
  )
}

function Splash({ message, error }: { message: string; error?: boolean }) {
  return (
    <div className="flex min-h-screen justify-center bg-frame">
      <div className="flex min-h-screen w-full max-w-app flex-col items-center justify-center bg-bg px-8 shadow-[0_0_60px_rgba(0,0,0,0.06)]">
        {!error && (
          <div className="mb-4 h-8 w-8 animate-spin rounded-full border-[3px] border-line border-t-brand" />
        )}
        <p
          className={`text-center text-[14px] leading-relaxed ${error ? 'text-danger' : 'text-sub'}`}
        >
          {message}
        </p>
        {error && (
          <button
            onClick={() => signOutEverywhere()}
            className="mt-6 text-[13px] text-cap underline"
          >
            로그아웃
          </button>
        )}
      </div>
    </div>
  )
}
