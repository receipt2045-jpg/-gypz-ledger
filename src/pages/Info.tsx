import SiteFooter from '../components/SiteFooter'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, PenLine } from 'lucide-react'
import { amIAdmin, fetchPosts, type Post } from '../lib/posts'
import { happyClosed } from '../lib/happyHouse'
import { markStartSeen } from '../lib/startGuide'
import { oneteamHidden } from '../lib/groble'
import ShareList from '../components/ShareList'
import TodayEconomy, { IVORY, NAVY, SectionHead } from '../components/TodayEconomy'
import MoneyAd from '../components/MoneyAd'
import { ShareCover } from '../components/CuteArt'
import { openShare } from '../components/ShareMore'
import { COLUMN_SHARES } from '../lib/columns'
import { useColumnsLive } from '../lib/columnsLive'
import { COLLAB_EMAIL, COLLAB_URL } from '../lib/shareOffers'
import { shareDate } from '../lib/shares'

/**
 * 돈 공부 탭 (2026-09-30 '정보'로 시작 — 게시판 + 자산 로드맵 자리를 합쳤다. 2026-10-06 이름을 '돈 공부'로).
 *
 * 2026-12-01 새로 짰다 (결영: 목업 "이대로 만들어줘") — 남색·아이보리, 칸마다 위 굵은 줄 + 제목.
 *   왼쪽(폰은 위에서부터): 오늘의 경제(그날 마지막 글 큰 칸 + 앞선 글) → 가로 띠 광고 → 자료 나눔 → 칼럼 3편
 *   오른쪽(폰은 아래로): 계산기 목록 → 네모 광고(PC는 따라 내려옴, 폰은 띠 광고) → 원팀프로젝트 → 광고·협업 문의
 *   광고 자리는 협찬 전까지 우리 안내(1:1 상담)를 싣는다 — lib/shareOffers AD_SLOTS.
 *
 * 이야기(글쓰기·신고)는 누가 쓰고 누가 지우는지 정한 뒤에 연다.
 * 4,000명 단톡방이 그대로 들어오면 관리 없이는 못 버틴다.
 */
export default function Info() {
  useColumnsLive((s) => s.v) // 아이폰 앱이 새 칼럼을 받아 오면 다시 그린다
  const navigate = useNavigate()
  const [posts, setPosts] = useState<Post[] | null>(null)
  const [admin, setAdmin] = useState(false)

  useEffect(() => {
    let live = true
    fetchPosts(12)
      .then((p) => live && setPosts(p))
      .catch(() => live && setPosts([])) // 못 읽으면 칸을 숨긴다 — 나머지 정보는 그대로 본다
    amIAdmin()
      .then((a) => live && setAdmin(a))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])

  const goCalc = (to: string | null) => {
    if (!to) return
    markStartSeen('calcs')
    navigate(to)
  }

  // 칼럼 — 새 글 3편, 표지의 큰 글씨 썸네일
  const columns = (
    <section aria-label="칼럼" className="space-y-2.5">
      <SectionHead
        title="칼럼"
        more={`${COLUMN_SHARES.length}편 모두`}
        onMore={() => openShare(navigate, '/share?t=칼럼')}
      />
      <div className="grid grid-cols-3 items-start gap-2.5">
        {[...COLUMN_SHARES]
          .sort((a, b) => (a.date < b.date ? 1 : -1))
          .slice(0, 3)
          .map((c) => (
            <button
              key={c.slug}
              onClick={() => openShare(navigate, c.path)}
              className="block w-full min-w-0 text-left active:opacity-70"
            >
              <ShareCover item={c} className="aspect-[3/2] w-full rounded-lg" />
              <span className="mt-1.5 block text-[11.5px] text-cap">
                {c.category} · {shareDate(c.date)}
              </span>
              <span className="mt-0.5 line-clamp-2 block text-[13px] font-bold leading-snug text-ink">
                {c.title}
              </span>
            </button>
          ))}
      </div>
    </section>
  )

  // 계산기 — 폰: 옆으로 넘기는 한 줄 / PC: 오른쪽 줄 목록
  const calcs = (
    <section aria-label="계산기" className="space-y-2">
      <SectionHead title="계산기" />
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-col lg:gap-0 lg:overflow-visible lg:px-0">
        {CALCS.map((c) => (
          <button
            key={c.title}
            onClick={() => goCalc(c.to)}
            disabled={!c.to}
            className="flex w-[148px] shrink-0 flex-col items-start rounded-xl border border-line bg-white px-3.5 py-3 text-left active:bg-bg disabled:opacity-60 lg:w-full lg:rounded-none lg:border-0 lg:border-b lg:bg-transparent lg:px-0.5 lg:last:border-b-0"
          >
            <span className="block text-[13.5px] font-bold text-ink">{c.title}</span>
            <span className="block text-[11.5px] leading-snug text-cap">
              {c.to ? c.sub : '준비 중이에요'}
            </span>
          </button>
        ))}
      </div>
    </section>
  )

  // 원팀프로젝트 — 남색 띠 한 줄, 누르면 5기 부부 이야기
  const oneTeam = (
    <button
      onClick={() => navigate('/story')}
      className="flex w-full items-center gap-3 rounded-xl px-4 py-3.5 text-left active:opacity-90"
      style={{ background: NAVY }}
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-bold" style={{ color: IVORY }}>
          원팀프로젝트
        </span>
        <span className="block text-[12px] text-[#B9C0CF]">
          같은 고민을 하는 부부들과 함께 공부해요
        </span>
      </span>
      <ChevronRight size={18} className="shrink-0 text-[#B9C0CF]" />
    </button>
  )

  const economy = posts && posts.length > 0 && <TodayEconomy posts={posts} />

  return (
    <div className="animate-fade-up space-y-5">
      <header className="flex items-center justify-between px-1 pt-2">
        <h1 className="text-[18px] font-bold text-ink">돈 공부</h1>
        {admin && (
          <button
            onClick={() => navigate('/admin/posts')}
            className="flex items-center gap-1 rounded-full border border-line bg-white px-3 py-1.5 text-[12px] font-bold text-sub"
          >
            <PenLine size={13} /> 글 올리기
          </button>
        )}
      </header>

      <div className="space-y-7 lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start lg:gap-8 lg:space-y-0">
        <div className="space-y-7">
          {economy}
          <MoneyAd variant="band" />
          <ShareList count={5} />
          {columns}
        </div>
        <div className="space-y-5 lg:sticky lg:top-6">
          {calcs}
          <div className="hidden lg:block">
            <MoneyAd variant="box" />
          </div>
          {/* 폰: 계산기와 원팀프로젝트 사이에도 광고 띠 하나 (2026-12-02 결영) — PC는 위 네모 광고 */}
          <div className="lg:hidden">
            <MoneyAd variant="band" />
          </div>
          {!oneteamHidden() && oneTeam}
          <a
            href={COLLAB_URL}
            className="block text-center text-[12px] text-cap underline underline-offset-2"
          >
            광고·협업 문의 · {COLLAB_EMAIL}
          </a>
        </div>
      </div>
      <SiteFooter />
    </div>
  )
}

const CALCS: { title: string; sub: string; to: string | null }[] = [
  { title: '육아휴직', sub: '휴직 중 월 수령액', to: '/leave' },
  { title: '행복주택 소득', sub: happyClosed() ? '지난 모집 기준으로 가늠' : 'SH 3차 모집 기준', to: '/happy-house' },
  { title: '일본 쇼핑', sub: '세금까지 넣은 가격', to: '/japan-bag' },
  { title: '전세 vs 월세', sub: '손익분기 월세 계산', to: '/jeonse' },
  { title: '내집마련 대출 찾기', sub: '조건에 맞는 대출 비교', to: '/calc/home-loan' },
  { title: '집 살 때 드는 돈', sub: '잔금날 부대비용', to: '/calc/home-cost' },
  { title: '노후 준비', sub: '노후 자금 계산', to: '/calc/retire' },
  { title: '대출 이자', sub: '매달 갚는 돈 · 총 이자', to: '/calc/loan' },
]
