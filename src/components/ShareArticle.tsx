import { useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Check, Link2, Share2 } from 'lucide-react'
import OneTeamCard from './OneTeamCard'
import ShareMore from './ShareMore'
import ShareNav from './ShareNav'
import ShareBar from './ShareBar'
import { shareFormat, shareFullDay, type ShareItem } from '../lib/shares'
import { shareItem, shareOfPath, shareUrl, useShareViews, viewsLabel } from '../lib/shareViews'
import SiteFooter from './SiteFooter'

/**
 * 자료 나눔 글 한 편의 틀 (2026-10-27) — 금테크·증여 신고·지원금 계산기가 같이 쓴다.
 * 폰: 가운데 한 줄(전과 같음).
 * PC(lg): 1080px로 넓히고 표지는 제목·설명을 양옆에, 본문은 두 칸.
 * - 글(kind='guide'): 왼쪽 본문 + 오른쪽 따라오는 목차·링크 복사
 * - 계산기(kind='calc'): 왼쪽 따라오는 입력 + 오른쪽 결과·설명. 폰에선 입력이 먼저라 순서가 같다
 * 맨 끝(다른 자료 → 원팀프로젝트 → 자료 출처)은 넓게 한 줄.
 */
export default function ShareArticle({
  kind,
  hero,
  side,
  toc,
  children,
  sources,
  skip,
}: {
  kind: 'guide' | 'calc'
  hero: ReactNode
  /** calc: 입력 칸(왼쪽, 따라옴). guide에선 안 쓴다 */
  side?: ReactNode
  /** guide: 오른쪽 목차 — 각 섹션은 ShareSection(no)로 id가 붙는다 */
  toc?: { no: number; title: string }[]
  children: ReactNode
  sources: ReactNode
  /** 맨 끝 '이런 자료도 있어요'에서 뺄 자료 주소 */
  skip?: string[]
}) {
  const navigate = useNavigate()
  const item = shareOfPath(useLocation().pathname)
  return (
    <div className="min-h-screen bg-bg break-keep">
      <ShareNav active={item ? shareFormat(item) : null} />
      <div className="mx-auto w-full max-w-app lg:max-w-[1080px]">
        <div className="space-y-4 px-4 pb-10 pt-5 lg:space-y-6 lg:px-10 lg:pb-16 lg:pt-8">
          {hero}

          {kind === 'calc' ? (
            <div className="space-y-4 lg:grid lg:grid-cols-[400px_minmax(0,1fr)] lg:items-start lg:gap-6 lg:space-y-0">
              <div className="lg:sticky lg:top-6">{side}</div>
              <div className="min-w-0 space-y-4 lg:space-y-6">{children}</div>
            </div>
          ) : (
            <div className="space-y-4 lg:grid lg:grid-cols-[minmax(0,1fr)_280px] lg:items-start lg:gap-8 lg:space-y-0">
              <div className="min-w-0 space-y-4 lg:space-y-6">{children}</div>
              {toc && <Toc toc={toc} />}
            </div>
          )}

          {/* 어피티처럼 글 끝 공유하기 (2026-12-01) — # 없는 글 주소 */}
          {item && (
            <div className="lg:max-w-[760px]">
              <ShareBar url={shareUrl(item)} title={item.title} />
            </div>
          )}

          <div className="lg:pt-6">
            <ShareMore wide skip={skip} />
          </div>
          <OneTeamCard square onStory={() => navigate('/story')} />
          <div className="px-1 pt-2 text-[12px] leading-relaxed text-cap lg:max-w-[760px]">
            {sources}
          </div>
        </div>
        <SiteFooter />
      </div>
    </div>
  )
}

/**
 * 글 맨 위 (2026-11-30 어피티식으로 다시) — 검은 상자 대신 흰 바탕에 큰 제목.
 * 분류 경로(종류 › 주제) → 제목 → 설명 → 연재명·날짜·읽는 시간·본 사람 + 공유. 표지 그림은 없다(2026-12-01).
 * kicker(예: 결영이네 짠순이 살림)는 연재 이름으로 날짜 앞에 둔다. 자료 목록에 없는 주소면 kicker를 맨 위에.
 */
export function ShareHero({
  kicker,
  title,
  lead,
  viewsOnly = false,
}: {
  kicker: string
  title: ReactNode
  lead: ReactNode
  /** 연재명·날짜·읽는 시간은 빼고 본 사람만 (2026-12-07 식단 달력: 결영 "이 부분은 지워줘, 몇 명이 봤어요는 냅두고") */
  viewsOnly?: boolean
}) {
  const item = shareOfPath(useLocation().pathname)
  const views = useShareViews()
  const seen = item ? viewsLabel(views[item.slug]) : null
  return (
    <section className="pt-1 lg:pt-2">
      <p className="text-[13px] font-semibold text-cap lg:text-[14px]">
        {/* 종류와 주제가 같으면 한 번만 — '집밥 › 집밥' (2026-12-22) */}
        {item ? [...new Set([shareFormat(item), item.category])].join(' › ') : kicker}
      </p>
      <h1 className="mt-2 text-[27px] font-extrabold leading-[1.35] text-ink lg:text-[40px] lg:leading-[1.3]">
        {title}
      </h1>
      <p className="mt-3 text-[16px] leading-relaxed text-sub lg:max-w-[780px] lg:text-[18px] [&_b]:text-brand">
        {lead}
      </p>
      <div className="mt-4 flex items-center justify-between gap-3 border-b border-line pb-4">
        <p className="min-w-0 text-[13px] leading-relaxed text-cap lg:text-[14px]">
          {item && viewsOnly && seen && `${seen}이 봤어요`}
          {item && !viewsOnly && <span className="font-bold text-brand">{kicker}</span>}
          {item && !viewsOnly && (
            <>
              {' · '}
              {shareFullDay(item.date)} · {item.minutes}분{seen && ` · ${seen}이 봤어요`}
            </>
          )}
        </p>
        {item && <HeroShare item={item} />}
      </div>
      {/* 글 맨 위 표지 그림은 뺐다 (2026-12-01 결영: "의미 없는 그림들 모두 빼") — 제목 아래 바로 본문 */}
    </section>
  )
}

/** 글 맨 위 공유 — 폰은 공유 창, 안 되면 링크 복사 */
function HeroShare({ item }: { item: ShareItem }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      onClick={() =>
        void shareItem(item).then((r) => {
          if (r === 'copied') {
            setCopied(true)
            setTimeout(() => setCopied(false), 2000)
          }
        })
      }
      className="flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[13px] font-bold text-ink shadow-card active:bg-line"
    >
      {copied ? <Check size={14} className="text-brand" /> : <Share2 size={14} />}
      {copied ? '복사했어요' : '공유'}
    </button>
  )
}

/** 번호 붙은 흰 카드. PC 목차에서 #share-sec-N으로 찾아온다 */
export function ShareSection({
  no,
  title,
  children,
}: {
  no: number
  title: string
  children: ReactNode
}) {
  return (
    <section
      id={`share-sec-${no}`}
      className="scroll-mt-6 rounded-card bg-card px-5 py-6 shadow-card lg:px-8 lg:py-8"
    >
      <div className="flex items-center gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand text-[15px] font-extrabold text-white">
          {no}
        </span>
        <h2 className="text-[21px] font-extrabold leading-snug text-ink lg:text-[23px]">{title}</h2>
      </div>
      <div className="mt-5">{children}</div>
    </section>
  )
}

/** PC 오른쪽 — 따라오는 목차 + 링크 복사 */
function Toc({ toc }: { toc: { no: number; title: string }[] }) {
  const { pathname } = useLocation()
  const [copied, setCopied] = useState(false)
  const copy = () => {
    // # 없는 주소 — 카톡이 이 글 미리보기 카드를 읽는다 (2026-12-01)
    const url = `https://moabuli.com${pathname.replace(/\/+$/, '')}`
    navigator.clipboard
      ?.writeText(url)
      .then(() => {
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      })
      .catch(() => undefined)
  }
  return (
    <aside aria-label="목차" className="hidden lg:sticky lg:top-6 lg:block">
      <div className="rounded-card bg-card px-5 py-5 shadow-card">
        <p className="text-[13px] font-bold text-cap">이 글 목차</p>
        <ol className="mt-3 space-y-1">
          {toc.map((t) => (
            <li key={t.no}>
              <button
                onClick={() =>
                  document
                    .getElementById(`share-sec-${t.no}`)
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }
                className="flex w-full gap-2 rounded-lg px-2 py-1.5 text-left text-[14px] leading-snug text-sub hover:bg-bg hover:text-ink"
              >
                <span className="tnum shrink-0 font-bold text-brand">{t.no}</span>
                {t.title}
              </button>
            </li>
          ))}
        </ol>
      </div>
      <button
        onClick={copy}
        className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-btn bg-card py-3 text-[14px] font-bold text-ink shadow-card hover:bg-line"
      >
        {copied ? <Check size={16} className="text-brand" /> : <Link2 size={16} />}
        {copied ? '링크를 복사했어요' : '이 자료 링크 복사'}
      </button>
    </aside>
  )
}
