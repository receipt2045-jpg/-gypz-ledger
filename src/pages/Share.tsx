import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Check, ChevronLeft, ChevronRight, Eye, Hourglass, Share2 } from 'lucide-react'
import OneTeamCard from '../components/OneTeamCard'
import SiteFooter from '../components/SiteFooter'
import { openShare } from '../components/ShareMore'
import { useLedgerStore } from '../lib/store'
import { useIsPc } from '../lib/useIsPc'
import {
  SHARE_CATEGORIES,
  SHARE_FORMATS,
  isNewShare,
  parseShareCategory,
  parseShareFormat,
  shareDate,
  shareDay,
  shareFormat,
  sharesByDate,
  type ShareCategory,
  type ShareFormat,
  type ShareItem,
} from '../lib/shares'
import { shareItem, useShareViews, viewsLabel } from '../lib/shareViews'
import { fetchPosts, POST_KIND_LABEL, postSummary, type Post } from '../lib/posts'
import { COLLAB_URL, ONETEAM_URL, adOfDay } from '../lib/shareOffers'

type Views = Record<string, number>

/**
 * 결영이네 자료 나눔 (2026-10-24) — 로그인 없이 열리는 공개 목록. 단톡방 공지에 이 링크 하나만 걸어 둔다.
 *
 * 2026-11-30 어피티(uppity.co.kr)처럼 다시 짰다 (결영: "이거처럼 우리도 자료함 바꾸자"):
 * - 첫 화면: 위 메뉴(종류) → 대표 자료 3장(옆으로 넘김) → 원팀프로젝트 띠 → 종류별 칸
 *   (오늘의 경제 · 계산기 · [광고] · 비교·정리 · 머니툰 · 집밥), 칸마다 '더 보기'
 * - 메뉴에서 종류를 고르거나(#/share?t=계산기) 주제를 고르면(#/share?c=육아) 예전 목록 — 주제 칩·많이 본 순
 * - 수익 칸은 결영이 고른 넷: 원팀프로젝트 · 쿠팡 파트너스(글 끝) · 광고칸 · 상담 연결 (lib/shareOffers)
 */
export default function Share() {
  const navigate = useNavigate()
  const isPc = useIsPc()
  const inApp = useLedgerStore((st) => st.status === 'ready')
  const [params, setParams] = useSearchParams()
  const fmt = parseShareFormat(params.get('t'))
  const cat = parseShareCategory(params.get('c'))
  const home = !fmt && !cat
  const go = (t: ShareFormat | null, c: ShareCategory | null) => {
    const next: Record<string, string> = {}
    if (t) next.t = t
    if (c) next.c = c
    setParams(next, { replace: true })
    window.scrollTo(0, 0)
  }
  const views = useShareViews()
  const all = sharesByDate()
  const open = (s: ShareItem) => openShare(navigate, s.path)

  // 오늘의 경제 — 남편 시황·경제 뉴스 최신 글 (못 읽으면 칸을 숨긴다)
  const [posts, setPosts] = useState<Post[]>([])
  useEffect(() => {
    if (!home) return
    let live = true
    fetchPosts(8)
      .then((p) => live && setPosts(p.filter((x) => x.kind !== 'notice').slice(0, 4)))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [home])

  const back = inApp && (
    <button
      onClick={() => navigate('/info')}
      className="-ml-1 flex items-center gap-0.5 text-[14px] font-semibold text-sub"
    >
      <ChevronLeft size={19} />돈 공부
    </button>
  )
  const edge = isPc ? '-mx-10 px-10' : '-mx-5 px-5'
  const menu = (
    <nav
      aria-label="자료 종류"
      className={`no-scrollbar sticky top-0 z-10 flex gap-5 overflow-x-auto border-b border-line bg-white/95 backdrop-blur ${edge}`}
    >
      <MenuTab on={home} onClick={() => go(null, null)}>
        전체
      </MenuTab>
      <MenuTab on={false} onClick={() => openShare(navigate, '/news')}>
        오늘의 경제
      </MenuTab>
      {SHARE_FORMATS.map((f) => (
        <MenuTab key={f} on={fmt === f} onClick={() => go(f, null)}>
          {f}
        </MenuTab>
      ))}
    </nav>
  )

  const body = home ? (
    <HomeView all={all} views={views} posts={posts} isPc={isPc} open={open} go={go} />
  ) : (
    <ListView all={all} views={views} fmt={fmt} cat={cat} isPc={isPc} open={open} go={go} />
  )

  const outro = (
    <>
      {!home && <OneTeamCard onStory={() => navigate('/story')} />}
      {!inApp && (
        <a
          href="#/"
          className="mt-3 flex w-full items-center justify-center gap-0.5 py-3 text-[14px] font-bold text-brand"
        >
          모아불리 가계부 둘러보기
          <ChevronRight size={16} />
        </a>
      )}
    </>
  )

  if (isPc) {
    return (
      <div className="min-h-screen bg-white break-keep">
        <div className="mx-auto max-w-[1080px] px-10 pb-16 pt-8">
          {back}
          <header className="pt-6">
            <h1 className="text-[30px] font-extrabold text-ink">결영이네 자료 나눔</h1>
            <p className="mt-1.5 text-[16px] text-sub">단톡방에서 나눈 자료를 모아 뒀어요</p>
          </header>
          <div className="mt-5">{menu}</div>
          {body}
          <div className="mx-auto mt-16 max-w-[560px]">{outro}</div>
        </div>
        <SiteFooter />
      </div>
    )
  }

  return (
    <div className="flex min-h-screen justify-center bg-white break-keep">
      <div className="w-full max-w-app">
        <div className="px-5 pb-10 pt-6">
          {back}
          <header className="pt-4">
            <h1 className="text-[24px] font-extrabold text-ink">결영이네 자료 나눔</h1>
            <p className="mt-1 text-[14.5px] text-sub">단톡방에서 나눈 자료를 모아 뒀어요</p>
          </header>
          <div className="mt-4">{menu}</div>
          {body}
          <div className="mt-12">{outro}</div>
        </div>
        <SiteFooter />
      </div>
    </div>
  )
}

function MenuTab({
  on,
  onClick,
  children,
}: {
  on: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      onClick={onClick}
      aria-current={on ? 'page' : undefined}
      className={`shrink-0 border-b-2 py-3 text-[15px] font-bold transition-colors ${
        on ? 'border-ink text-ink' : 'border-transparent text-sub hover:text-ink'
      }`}
    >
      {children}
    </button>
  )
}

// ── 첫 화면 ──

function HomeView({
  all,
  views,
  posts,
  isPc,
  open,
  go,
}: {
  all: ShareItem[]
  views: Views
  posts: Post[]
  isPc: boolean
  open: (s: ShareItem) => void
  go: (t: ShareFormat | null, c: ShareCategory | null) => void
}) {
  const navigate = useNavigate()
  const of = (f: ShareFormat) => all.filter((s) => shareFormat(s) === f)
  const popular = [...all]
    .filter((s) => (views[s.slug] ?? 0) > 0)
    .sort((a, b) => (views[b.slug] ?? 0) - (views[a.slug] ?? 0))
    .slice(0, 3)

  const grid = (items: ShareItem[], n: number) => (
    <div className="grid grid-cols-2 items-start gap-x-3 gap-y-6 lg:grid-cols-4 lg:gap-x-5">
      {items.slice(0, n).map((s) => (
        <Tile key={s.slug} item={s} isPc={isPc} onOpen={() => open(s)} />
      ))}
    </div>
  )

  const calcs = of('계산기')
  const guides = of('비교·정리')
  const toons = of('머니툰')
  const meals = of('집밥')

  return (
    <div className="mt-5 space-y-12 lg:mt-6 lg:space-y-14">
      <Hero items={all.slice(0, 3)} isPc={isPc} open={open} />

      <OneTeamBand popular={popular} open={open} />

      {posts.length > 0 && (
        <Section title="오늘의 경제" more="더 보기" onMore={() => openShare(navigate, '/news')}>
          <div className="lg:grid lg:grid-cols-4 lg:items-start lg:gap-5">
            {posts.map((p) => (
              <button
                key={p.id}
                onClick={() => openShare(navigate, `/news/${p.id}`)}
                className="flex w-full gap-3 border-b border-line py-3 text-left last:border-b-0 hover:opacity-80 lg:block lg:border-0 lg:py-0"
              >
                <span className="flex aspect-[4/3] w-[76px] shrink-0 items-center justify-center rounded-xl bg-bg text-[13px] font-bold text-cap lg:w-full lg:text-[15px]">
                  {POST_KIND_LABEL[p.kind]}
                </span>
                <span className="min-w-0 lg:mt-3 lg:block">
                  <span className="block text-[12.5px] text-cap">
                    {POST_KIND_LABEL[p.kind]} · {shareDay(p.postDate)}
                  </span>
                  <span className="mt-0.5 line-clamp-2 block text-[15px] font-bold leading-snug text-ink">
                    {p.title}
                  </span>
                  <span className="mt-1 line-clamp-2 hidden text-[13.5px] leading-relaxed text-sub lg:block">
                    {postSummary(p.body)}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </Section>
      )}

      {calcs.length > 0 && (
        <Section title="계산기" more={`${calcs.length}개 모두`} onMore={() => go('계산기', null)}>
          {grid(calcs, 4)}
        </Section>
      )}

      <AdBox />

      {guides.length > 0 && (
        <Section
          title="비교·정리"
          more={`${guides.length}개 모두`}
          onMore={() => go('비교·정리', null)}
        >
          {isPc ? (
            grid(guides, 4)
          ) : (
            <div>
              {guides.slice(0, 4).map((s) => (
                <Row key={s.slug} item={s} onOpen={() => open(s)} />
              ))}
            </div>
          )}
        </Section>
      )}

      {toons.length > 0 && (
        <Section title="머니툰" more={`${toons.length}편 모두`} onMore={() => go('머니툰', null)}>
          <div className="grid grid-cols-3 items-start gap-x-2.5 gap-y-5 lg:grid-cols-6 lg:gap-x-4">
            {toons.slice(0, isPc ? 6 : 3).map((s) => (
              <button key={s.slug} onClick={() => open(s)} className="text-left hover:opacity-80">
                <Cover
                  item={s}
                  className="aspect-[3/4] rounded-xl"
                  emoji="text-[40px]"
                  small={!isPc}
                />
                <p className="mt-2 line-clamp-2 text-[14px] font-bold leading-snug text-ink">
                  {s.title}
                </p>
              </button>
            ))}
          </div>
        </Section>
      )}

      {meals.length > 0 && (
        <Section title="집밥" more={`${meals.length}개 모두`} onMore={() => go('집밥', null)}>
          {grid(meals, 4)}
        </Section>
      )}
    </div>
  )
}

/** 대표 자료 3장 — 옆으로 넘긴다. PC는 어피티처럼 왼쪽 표지 + 오른쪽 가운데 글 */
function Hero({
  items,
  isPc,
  open,
}: {
  items: ShareItem[]
  isPc: boolean
  open: (s: ShareItem) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState(0)
  const onScroll = () => {
    const el = ref.current
    if (el && el.clientWidth) setAt(Math.round(el.scrollLeft / el.clientWidth))
  }
  const to = (i: number) => {
    const el = ref.current
    if (el) el.scrollTo?.({ left: i * el.clientWidth, behavior: 'smooth' })
    setAt(i)
  }
  if (items.length === 0) return null
  return (
    <section aria-label="대표 자료">
      <div
        ref={ref}
        onScroll={onScroll}
        className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto lg:border-b lg:border-ink"
      >
        {items.map((s) => (
          <div key={s.slug} className="w-full shrink-0 snap-start">
            <button
              onClick={() => open(s)}
              className="block w-full text-left active:opacity-80 lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-center"
            >
              <Cover
                item={s}
                className={isPc ? 'aspect-[16/10]' : 'aspect-[16/9] rounded-2xl'}
                emoji={isPc ? 'text-[110px]' : 'text-[72px]'}
              />
              <div className="mt-4 lg:mt-0 lg:px-12 lg:text-center">
                <Tag item={s} />
                <p className="mt-2 text-[22px] font-extrabold leading-snug text-ink lg:text-[30px]">
                  {s.title}
                </p>
                <p className="mt-1.5 line-clamp-3 text-[14.5px] leading-relaxed text-sub lg:text-[16px]">
                  {s.sub}
                </p>
                <span className="mt-3 inline-block border-b border-ink text-[14px] font-bold text-ink">
                  더 보기
                </span>
              </div>
            </button>
          </div>
        ))}
      </div>
      {items.length > 1 && (
        <div className="mt-3 flex justify-center gap-1.5 lg:mt-4">
          {items.map((s, i) => (
            <button
              key={s.slug}
              onClick={() => to(i)}
              aria-label={`대표 자료 ${i + 1}번째`}
              aria-pressed={at === i}
              className={`h-2 rounded-full transition-all ${at === i ? 'w-5 bg-ink' : 'w-2 bg-line'}`}
            />
          ))}
        </div>
      )}
    </section>
  )
}

/** 단톡방 칸 자리 — 원팀프로젝트 (2026-11-30 결영 선택). 옆에 지금 많이 보는 자료 */
function OneTeamBand({ popular, open }: { popular: ShareItem[]; open: (s: ShareItem) => void }) {
  return (
    <section
      aria-label="원팀프로젝트"
      className="rounded-2xl bg-brand/10 px-5 py-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-center lg:gap-10 lg:px-9 lg:py-8"
    >
      <div>
        <p className="text-[13px] font-bold text-brand">원팀프로젝트</p>
        <p className="mt-1 text-[20px] font-extrabold leading-snug text-ink lg:text-[23px]">
          부부가 &apos;원팀&apos;으로 하는 40일 재테크
        </p>
        <p className="mt-1.5 text-[14.5px] leading-relaxed text-sub">
          절약·절세로 지키고, 부수입·투자로 불리는 4단계를 같이 해요
        </p>
        <a
          href={ONETEAM_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 flex w-full items-center justify-center gap-0.5 rounded-btn bg-brand py-3.5 text-[15px] font-bold text-white active:bg-brand-dark lg:inline-flex lg:w-auto lg:px-7"
        >
          원팀프로젝트 보기
          <ChevronRight size={17} />
        </a>
      </div>
      {popular.length > 0 && (
        <div className="mt-5 rounded-xl bg-white px-4 py-3 lg:mt-0">
          <p className="text-[13px] font-bold text-cap">지금 많이 보는 자료</p>
          <ol>
            {popular.map((s, i) => (
              <li key={s.slug} className="border-b border-line last:border-b-0">
                <button
                  onClick={() => open(s)}
                  className="flex w-full items-center gap-3 py-3 text-left hover:opacity-70"
                >
                  <span className="tnum w-3 shrink-0 text-[16px] font-bold text-brand">
                    {i + 1}
                  </span>
                  <span className="text-[15px] font-bold leading-snug text-ink">{s.title}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  )
}

/** 칸 사이 광고 자리 — 지금은 우리 상담, 협찬이 들어오면 lib/shareOffers AD_SLOTS에 한 줄 */
function AdBox() {
  const navigate = useNavigate()
  const ad = adOfDay()
  const cta =
    'mt-4 flex w-full shrink-0 items-center justify-center gap-0.5 rounded-btn bg-ink py-3 text-[14.5px] font-bold text-white lg:mt-0 lg:w-auto lg:px-6'
  return (
    <aside aria-label="광고" className="rounded-2xl border border-line px-5 py-5 lg:px-8">
      <div className="flex items-center justify-between">
        <span className="rounded bg-bg px-1.5 py-0.5 text-[11px] font-bold text-cap">광고</span>
        <a
          href={COLLAB_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[12.5px] text-cap underline underline-offset-2"
        >
          광고·협업 문의
        </a>
      </div>
      <div className="mt-3 lg:flex lg:items-center lg:justify-between lg:gap-8">
        <div>
          <p className="text-[13px] font-bold text-brand">{ad.kicker}</p>
          <p className="mt-0.5 text-[18px] font-extrabold leading-snug text-ink">{ad.title}</p>
          <p className="mt-1 text-[14px] text-sub">{ad.sub}</p>
        </div>
        {ad.to ? (
          <button onClick={() => openShare(navigate, ad.to!)} className={cta}>
            {ad.cta}
            <ChevronRight size={16} />
          </button>
        ) : (
          <a href={ad.href} target="_blank" rel="sponsored noopener noreferrer" className={cta}>
            {ad.cta}
            <ChevronRight size={16} />
          </a>
        )}
      </div>
    </aside>
  )
}

function Section({
  title,
  more,
  onMore,
  children,
}: {
  title: string
  more: string
  onMore: () => void
  children: ReactNode
}) {
  return (
    <section aria-label={title}>
      <div className="mb-4 flex items-baseline justify-between lg:border-t lg:border-ink lg:pt-4">
        <h2 className="text-[20px] font-extrabold text-ink">{title}</h2>
        <button
          onClick={onMore}
          className="flex items-center text-[13.5px] font-semibold text-sub hover:text-ink"
        >
          {more}
          <ChevronRight size={15} />
        </button>
      </div>
      {children}
    </section>
  )
}

/** 칸 카드 — 표지, 주제·날짜, 제목 (PC는 설명 두 줄까지) */
function Tile({ item, isPc, onOpen }: { item: ShareItem; isPc: boolean; onOpen: () => void }) {
  return (
    <button onClick={onOpen} className="text-left hover:opacity-80">
      <Cover item={item} className="aspect-[3/2] rounded-xl" emoji="text-[44px]" share={isPc} />
      <p className="mt-2 text-[12.5px] text-cap">
        {item.category} · {shareDay(item.date)}
      </p>
      <p className="mt-0.5 line-clamp-2 text-[15px] font-bold leading-snug text-ink lg:text-[16px]">
        {item.title}
      </p>
      {isPc && (
        <p className="mt-1 line-clamp-2 text-[13.5px] leading-relaxed text-sub">{item.sub}</p>
      )}
    </button>
  )
}

/** 폰 비교·정리 — 왼쪽 작은 표지 + 오른쪽 글 */
function Row({ item, onOpen }: { item: ShareItem; onOpen: () => void }) {
  return (
    <button
      onClick={onOpen}
      className="flex w-full items-center gap-3.5 border-b border-line py-3 text-left last:border-b-0 active:opacity-70"
    >
      <Cover
        item={item}
        className="aspect-[3/2] w-[104px] shrink-0 rounded-xl"
        emoji="text-[34px]"
        small
      />
      <span className="min-w-0">
        <span className="block text-[12.5px] text-cap">
          {item.category} · {shareDay(item.date)}
        </span>
        <span className="mt-0.5 line-clamp-2 block text-[15px] font-bold leading-snug text-ink">
          {item.title}
        </span>
      </span>
    </button>
  )
}

function Tag({ item }: { item: ShareItem }) {
  return (
    <span className="inline-block rounded bg-brand/10 px-2 py-0.5 text-[12px] font-bold text-brand">
      {shareFormat(item)} · {item.category}
    </span>
  )
}

// ── 종류·주제를 고른 목록 (예전 목록 — 주제 칩·많이 본 순) ──

function ListView({
  all,
  views,
  fmt,
  cat,
  isPc,
  open,
  go,
}: {
  all: ShareItem[]
  views: Views
  fmt: ShareFormat | null
  cat: ShareCategory | null
  isPc: boolean
  open: (s: ShareItem) => void
  go: (t: ShareFormat | null, c: ShareCategory | null) => void
}) {
  const [popular, setPopular] = useState(false)
  const byFmt = fmt ? all.filter((s) => shareFormat(s) === fmt) : all
  const byCat = cat ? byFmt.filter((s) => s.category === cat) : byFmt
  const shown = popular
    ? [...byCat].sort((a, b) => (views[b.slug] ?? 0) - (views[a.slug] ?? 0))
    : byCat
  const listTitle = cat
    ? fmt
      ? `${fmt} · ${cat} ${shown.length}개`
      : `${cat} 자료 ${shown.length}개`
    : `${fmt} ${shown.length}개`

  const chips = (
    <Chips
      cat={cat}
      setCat={(c) => go(fmt, c)}
      popular={popular}
      setPopular={setPopular}
      items={byFmt}
    />
  )

  return (
    <div className="mt-4">
      <div className="no-scrollbar overflow-x-auto pb-1">{chips}</div>
      <section aria-label="자료 목록" className="mt-5">
        <h2 className="text-[20px] font-extrabold text-ink lg:text-[22px]">{listTitle}</h2>
        {isPc ? (
          <div className="mt-6 grid grid-cols-3 items-start gap-x-6 gap-y-10">
            {shown.map((s) => (
              <button key={s.slug} onClick={() => open(s)} className="text-left hover:opacity-80">
                <Cover item={s} className="aspect-[3/2] rounded-2xl" emoji="text-[56px]" share />
                <p className="mt-3 text-[13px] text-cap">{s.category}</p>
                <p className="mt-0.5 text-[18px] font-extrabold leading-snug text-ink">{s.title}</p>
                <p className="mt-1 line-clamp-2 text-[14.5px] leading-relaxed text-sub">{s.sub}</p>
                <Meta item={s} views={views} />
              </button>
            ))}
          </div>
        ) : (
          <div className="mt-5 space-y-9">
            {shown.map((s) => (
              <button key={s.slug} onClick={() => open(s)} className="block w-full text-left">
                <Cover item={s} className="aspect-[16/9] rounded-2xl" emoji="text-[64px]" share />
                <p className="mt-3 text-[18px] font-extrabold leading-snug text-ink">{s.title}</p>
                <p className="mt-1 text-[14.5px] leading-relaxed text-sub">{s.sub}</p>
                <Meta item={s} views={views} />
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

function Chips({
  cat,
  setCat,
  popular,
  setPopular,
  items,
}: {
  cat: ShareCategory | null
  setCat: (c: ShareCategory | null) => void
  popular: boolean
  setPopular: (v: boolean) => void
  items: ShareItem[]
}) {
  const count = (c: ShareCategory | null) =>
    c ? items.filter((s) => s.category === c).length : items.length
  // 이 종류에 없는 주제는 칩을 안 보여 준다 (고른 주제는 0개여도 남긴다)
  const cats = SHARE_CATEGORIES.filter((c) => count(c) > 0 || c === cat)
  return (
    <div className="flex gap-2">
      <button
        onClick={() => setPopular(!popular)}
        aria-pressed={popular}
        className={`shrink-0 rounded-full px-3.5 py-1.5 text-[14px] font-bold transition-colors ${
          popular ? 'bg-brand text-white' : 'bg-brand/10 text-brand active:bg-brand/20'
        }`}
      >
        많이 본 순
      </button>
      {[null, ...cats].map((c) => (
        <button
          key={c ?? '전체'}
          onClick={() => setCat(c)}
          aria-pressed={cat === c}
          className={`shrink-0 rounded-full px-3.5 py-1.5 text-[14px] font-bold transition-colors ${
            cat === c ? 'bg-ink text-white' : 'bg-bg text-sub active:bg-line'
          }`}
        >
          {c ?? '전체'}
          <span className="tnum ml-1 font-semibold opacity-60">{count(c)}</span>
        </button>
      ))}
    </div>
  )
}

/** 썸네일 자리 — 그림 파일이 생기기 전까지 그림 글자 + 바탕색. share면 오른쪽 위에 공유 버튼 */
function Cover({
  item,
  className,
  emoji,
  share = false,
  small = false,
}: {
  item: ShareItem
  className: string
  emoji: string
  share?: boolean
  /** 작은 표지 — NEW 딱지도 작게 */
  small?: boolean
}) {
  return (
    <div className={`relative flex items-center justify-center ${item.tint} ${className}`}>
      {share && <ShareIcon item={item} />}
      <span className={emoji} aria-hidden>
        {item.emoji}
      </span>
      {isNewShare(item) && (
        <span
          className={`absolute rounded bg-danger font-bold text-white ${small ? 'left-1.5 top-1.5 px-1 py-px text-[9.5px]' : 'left-3 top-3 px-2 py-0.5 text-[11px]'}`}
        >
          NEW
        </span>
      )}
    </div>
  )
}

function Meta({ item, views }: { item: ShareItem; views?: Views }) {
  const label = viewsLabel(views?.[item.slug])
  return (
    <p className="mt-1.5 flex flex-wrap items-center gap-x-1 text-[13px] text-cap">
      {label && (
        <span className="flex items-center gap-1 font-semibold text-sub">
          <Eye size={13} />
          {label}이 봤어요 ·
        </span>
      )}
      <Hourglass size={13} />
      {item.minutes}분 · {item.category} · {shareDate(item.date)}
    </p>
  )
}

/**
 * 카드 위 공유 버튼 — 카드 전체가 버튼이라 그 안에 버튼을 못 넣는다.
 * span(role=button)으로 두고 누르면 카드가 열리지 않게 막는다.
 */
function ShareIcon({ item }: { item: ShareItem }) {
  const [copied, setCopied] = useState(false)
  const go = async (e: React.SyntheticEvent) => {
    e.stopPropagation()
    e.preventDefault()
    if ((await shareItem(item)) === 'copied') {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }
  return (
    <span
      role="button"
      tabIndex={0}
      aria-label={`${item.title} 공유하기`}
      onClick={(e) => void go(e)}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && void go(e)}
      className="absolute right-3 top-3 flex h-9 items-center gap-1 rounded-full bg-white/90 px-2.5 text-[12px] font-bold text-ink shadow-card active:bg-white"
    >
      {copied ? <Check size={15} className="text-brand" /> : <Share2 size={15} />}
      {copied && '복사됨'}
    </span>
  )
}
