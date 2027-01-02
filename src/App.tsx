import { Routes, Route, Navigate } from 'react-router-dom'
import ScrollReset from './components/ScrollReset'
import UpdateBanner from './components/UpdateBanner'
import ShareDock from './components/ShareDock'
import { lazyPage } from './lib/lazyPage'

// 칼럼 한 편을 보러 온 사람이 가계부·관리자 화면까지 받지 않게 나눈다 (2027-01-02 점검 화면-16)
const AuthGate = lazyPage(() => import('./AppMain'))
const Story = lazyPage(() => import('./pages/Story'))
const Qna = lazyPage(() => import('./pages/Qna'))
const Consult = lazyPage(() => import('./pages/Consult'))
const ConsultInfo = lazyPage(() => import('./pages/ConsultInfo'))
const Legal = lazyPage(() => import('./pages/Legal'))
const AuthConfirm = lazyPage(() => import('./pages/AuthConfirm'))
const ParentalLeave = lazyPage(() => import('./pages/ParentalLeave'))
const Gold = lazyPage(() => import('./pages/Gold'))
const Recipes = lazyPage(() => import('./pages/Recipes'))
const GiftGuide = lazyPage(() => import('./pages/GiftGuide'))
const ChildBenefit = lazyPage(() => import('./pages/ChildBenefit'))
const Coupang = lazyPage(() => import('./pages/Coupang'))
const Cofix = lazyPage(() => import('./pages/Cofix'))
const JeonseWolse = lazyPage(() => import('./pages/JeonseWolse'))
const HappyHouse = lazyPage(() => import('./pages/HappyHouse'))
const JapanBag = lazyPage(() => import('./pages/JapanBag'))
const Survey = lazyPage(() => import('./pages/Survey'))
const Auto = lazyPage(() => import('./pages/Auto'))
const Values = lazyPage(() => import('./pages/Values'))
const Toothpaste = lazyPage(() => import('./pages/Toothpaste'))
const Moraxella = lazyPage(() => import('./pages/Moraxella'))
const MealCalendar = lazyPage(() => import('./pages/MealCalendar'))
const Column = lazyPage(() => import('./pages/Column'))
const Share = lazyPage(() => import('./pages/Share'))
const PublicNews = lazyPage(() => import('./pages/PublicNews'))
const YearReview = lazyPage(() => import('./pages/YearReview'))

/** 배포할 때 본문까지 미리 그려 두는 화면 (src/prerender.tsx) — 이 화면 파일을 먼저 받아야 깜빡임 없이 이어받는다 */
const PRERENDERED: [RegExp, { preload: () => Promise<void> }][] = [
  [/^\/column\/\d+$/, Column],
  [/^\/(column|share)$/, Share],
  [/^\/qna$/, Qna],
  [/^\/gift-guide$/, GiftGuide],
  [/^\/child-benefit$/, ChildBenefit],
  [/^\/jeonse$/, JeonseWolse],
  [/^\/gold$/, Gold],
  [/^\/coupang$/, Coupang],
  [/^\/toothpaste$/, Toothpaste],
  [/^\/moraxella$/, Moraxella],
  [/^\/happy-house$/, HappyHouse],
  [/^\/japan-bag$/, JapanBag],
]

/** 그 주소의 화면 파일을 받는다 — 미리 그려 두지 않는 주소면 null */
export function preloadPage(path: string): Promise<void> | null {
  const p = path.split('?')[0].replace(/\/+$/, '')
  return PRERENDERED.find(([re]) => re.test(p))?.[1].preload() ?? null
}

export default function App() {
  return (
    <>
      {/* 홈 화면 앱은 옛 파일을 붙들고 있는 일이 잦다 — 새로 배포되면 알려준다 */}
      <UpdateBanner />
      {/* 다른 화면으로 가면 맨 위부터 (2027-01-02) */}
      <ScrollReset />
      <Routes>
        {/* 방침·약관은 로그인 전에도 열람 가능 */}
        <Route path="/legal/:doc" element={<Legal />} />
        {/* 메일 링크(가입 확인·비밀번호 재설정) — moabuli.com에서 직접 처리해야 앱으로 열린다 */}
        <Route path="/auth/confirm" element={<AuthConfirm />} />
        {/* 육아휴직 계산기 — 영상·SNS에서 바로 들어오는 자리라 로그인 밖에 둔다 */}
        <Route path="/leave" element={<ParentalLeave />} />
        {/* 금테크 정리 — 단톡·인스타에서 바로 들어오는 자리라 로그인 밖에 둔다 */}
        <Route path="/gold" element={<Gold />} />
        {/* 집밥 레시피 — 한 끼 얼마·영양소. 공유 링크로 들어오는 자리라 로그인 밖에 둔다 */}
        <Route path="/recipes" element={<Recipes />} />
        <Route path="/recipes/:slug" element={<Recipes />} />
        {/* 아이 통장 증여 신고 정리 · 부모급여·아동수당 계산기 (2026-10-27) — 공개 자료 */}
        <Route path="/gift-guide" element={<GiftGuide />} />
        <Route path="/child-benefit" element={<ChildBenefit />} />
        {/* 쿠팡에서 돈 돌려받는 법 (2026-11-09) — 릴스 댓글 '쿠팡'으로 받은 링크가 오는 자리 */}
        <Route path="/coupang" element={<Coupang />} />
        {/* 코픽스 오르면 이자 얼마 더 (2026-11-17) — 머니그랩 코픽스 툰 댓글로 받은 링크가 오는 자리 */}
        <Route path="/cofix" element={<Cofix />} />
        {/* 전세 vs 월세 계산기 (2026-12-28) — 돼지툰 댓글로 받은 링크가 오는 자리 */}
        <Route path="/jeonse" element={<JeonseWolse />} />
        {/* 행복주택 소득 · 일본 쇼핑 실구매가 (2027-01-01) — 돼지툰 댓글로 받은 링크가 오는 자리 */}
        <Route path="/happy-house" element={<HappyHouse />} />
        <Route path="/japan-bag" element={<JapanBag />} />
        <Route path="/survey" element={<Survey />} />
        {/* 육아하면서 만든 AI 자동화 구조 + AI 자동화반 신청서 (2026-11-30) — 릴스 댓글 링크 */}
        <Route path="/auto" element={<Auto />} />
        <Route path="/values" element={<Values />} />
        {/* 부부 연말회고 (2026-12-27) — 배우자가 보낸 링크로 바로 들어오는 자리 */}
        <Route path="/year-review" element={<YearReview />} />
        {/* 무불소 아기치약 10종 비교 + 양치 파우치 3종 (2026-11-21) — 인스타 링크로 들어오는 자리 */}
        <Route path="/toothpaste" element={<Toothpaste />} />
        <Route path="/moraxella" element={<Moraxella />} />
        <Route path="/meals" element={<MealCalendar />} />
        {/* 머니툰은 2026-12-21 모든 버전에서 뺐다 — 예전에 나간 링크는 자료 목록으로 */}
        <Route path="/money/*" element={<Navigate to="/share" replace />} />
        {/* 연말정산 카드 자료는 계산기 화면 하나로 합침 (2026-12-14) */}
        <Route path="/money/yeonmal-card" element={<Navigate to="/year-end-tax" replace />} />
        {/* 카페 칼럼 (2026-12-01) — 목록은 자료 나눔 '칼럼' 칸 */}
        <Route path="/column" element={<Navigate to="/share?t=칼럼" replace />} />
        <Route path="/column/:id" element={<Column />} />
        {/* 결영이네 자료 나눔 목록 (2026-10-24) — 단톡방 공지에 거는 링크 하나 */}
        <Route path="/share" element={<Share />} />
        {/* 오늘의 경제 — 카톡 톡방 링크로 들어오는 자리라 로그인 밖에 둔다 */}
        <Route path="/news" element={<PublicNews />} />
        <Route path="/news/:id" element={<PublicNews />} />
        {/* 원팀 프로젝트 이야기 — 카톡·인스타로 나누는 자리라 로그인 밖에 둔다 */}
        <Route path="/story" element={<Story />} />
        {/* 묻고 답하기·상담 신청 (2026-10-21) — 유튜브·인스타 링크로 들어오는 자리라 로그인 밖에 둔다 */}
        <Route path="/qna" element={<Qna />} />
        <Route path="/qna/:id" element={<Qna />} />
        <Route path="/consult" element={<ConsultInfo />} />
        <Route path="/consult/apply" element={<Consult />} />
        <Route path="*" element={<AuthGate />} />
      </Routes>
      {/* 자료 화면이면 맨 아래에 '몇 명이 봤어요 · 공유하기' (2026-11-21) */}
      <ShareDock />
    </>
  )
}

