import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Check, ChevronLeft, ChevronRight, ExternalLink, Share2 } from 'lucide-react'
import { ShareCover } from './CuteArt'
import ShareBar from './ShareBar'
import {
  POST_KIND_LABEL,
  fetchNewsMeta,
  fetchPosts,
  linkify,
  parseArticles,
  postSummary,
  sizedImage,
  type Article,
  type NewsMeta,
  type Post,
} from '../lib/posts'
import {
  boldNumbers,
  paragraphs,
  parseDetail,
  parsePick,
  readMinutes,
  splitPost,
  type DetailBlock,
  type PostSection,
  type StatRow,
} from '../lib/postArticle'
import { shareDay, shareFullDay } from '../lib/shares'

/**
 * '오늘의 경제' 글 하나 — 어피티식 읽는 화면 (2026-12-01).
 * 맨 위: 분류 경로 → 큰 제목 → 연재·날짜·읽는 시간 + 공유 → 귀여운 표지.
 * 본문: 한 줄 정리 상자 → 오늘의 숫자판 → 왜? / 우리 부부 계좌 → 오늘의 단어 카드 → 원문(소제목·점 목록).
 * 뉴스 글은 추천 기사 상자 → 주식·부동산 기사 줄(사진·언론사).
 */
export default function PostArticle({
  post,
  backLabel,
  onBack,
}: {
  post: Post
  backLabel: string
  onBack: () => void
}) {
  const sections = useMemo(() => splitPost(post.body), [post.body])
  const detail = sections.find((s) => s.kind === 'detail')
  const parsed = useMemo(() => (detail ? parseDetail(detail.lines) : null), [detail])
  const articles = useMemo(
    () => (sections.some((s) => s.kind === 'news') ? parseArticles(post) : []),
    [post, sections],
  )
  const meta = useNewsMeta(articles.length > 0)
  const lead = sections.find((s) => s.kind === 'lead')
  const pick = sections.find((s) => s.kind === 'pick')

  return (
    <article>
      <header className="pt-1 lg:pt-2">
        <p className="flex items-center text-[13px] font-semibold text-cap lg:text-[14px]">
          <button onClick={onBack} className="-ml-1 flex items-center gap-0.5 text-sub">
            <ChevronLeft size={17} />
            {backLabel}
          </button>
          <span className="mx-1.5">›</span>
          {POST_KIND_LABEL[post.kind]}
        </p>
        <h1 className="mt-2 text-[27px] font-extrabold leading-[1.35] text-ink lg:text-[38px] lg:leading-[1.3]">
          {post.title}
        </h1>
        <div className="mt-4 flex items-center justify-between gap-3 border-b border-line pb-4">
          <p className="min-w-0 text-[13px] text-cap lg:text-[14px]">
            <span className="font-bold text-brand">결영이네 오늘의 경제</span>
            {' · '}
            {shareFullDay(post.postDate)} · {readMinutes(post.body)}분
          </p>
          <ShareButton post={post} />
        </div>
        <ShareCover
          item={{
            slug: post.id,
            emoji: post.kind === 'news' ? '📰' : '📈',
            category: '재테크',
            tint: '',
          }}
          // 폰에선 그림 표지가 첫 화면을 다 차지해서 뺀다 (2026-12-01 결영: 폰 가독성) — 바로 한 줄 정리부터
          className="mt-5 hidden aspect-[21/7] rounded-3xl lg:flex"
          art="w-[34%] lg:w-[18%]"
        />
      </header>

      <div className="-mx-5 mt-6 bg-card px-5 py-8 lg:mx-0 lg:rounded-card lg:px-10 lg:py-10 lg:shadow-card">
        <div className="space-y-10 lg:space-y-12">
          {lead && <LeadBox label="한 줄 정리" lines={lead.lines} />}
          {pick && <PickBox lines={pick.lines} />}
          {parsed && parsed.stats.length > 0 && <StatBoard rows={parsed.stats} />}
          {sections.map((s, i) =>
            s.kind === 'lead' || s.kind === 'pick' ? null : (
              <Section
                key={i}
                section={s}
                blocks={s.kind === 'detail' ? (parsed?.blocks ?? []) : []}
                articles={articles.filter((a) => a.section === s.title)}
                meta={meta}
              />
            ),
          )}
        </div>
      </div>
      {/* 어피티처럼 글 끝 공유하기 (2026-12-01) — # 없는 글 주소라 톡방에 오늘의 경제 카드로 뜬다 */}
      <div className="mt-6">
        <ShareBar url={`https://moabuli.com/news/${post.id}`} title={post.title} />
      </div>
    </article>
  )
}

function useNewsMeta(on: boolean): Record<string, NewsMeta> {
  const [meta, setMeta] = useState<Record<string, NewsMeta>>({})
  useEffect(() => {
    if (!on) return
    let live = true
    fetchNewsMeta()
      .then((m) => live && setMeta(m))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [on])
  return meta
}

/** 글 공유 — 폰은 공유 창, 안 되면 링크 복사 */
function ShareButton({ post }: { post: Post }) {
  const [copied, setCopied] = useState(false)
  const share = async () => {
    // # 없는 주소 — 카톡이 '결영이네 오늘의 경제' 카드를 읽는다 (2026-12-01)
    const url = `https://moabuli.com/news/${post.id}`
    const data = { title: `${post.title} — 결영이네 오늘의 경제`, url }
    try {
      if (navigator.share) {
        await navigator.share(data)
        return
      }
    } catch {
      return // 공유 창을 닫은 것
    }
    await navigator.clipboard?.writeText(url).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  return (
    <button
      onClick={() => void share()}
      className="flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[13px] font-bold text-ink shadow-card active:bg-line"
    >
      {copied ? <Check size={14} className="text-brand" /> : <Share2 size={14} />}
      {copied ? '복사했어요' : '공유'}
    </button>
  )
}

/** 숫자는 굵게 — 훑어 읽을 때 눈이 먼저 가게 */
function Rich({ text, strong = 'font-bold text-ink' }: { text: string; strong?: string }) {
  return (
    <>
      {boldNumbers(text).map((p, i) =>
        p.b ? (
          <b key={i} className={strong}>
            {p.text}
          </b>
        ) : (
          <Fragment key={i}>{p.text}</Fragment>
        ),
      )}
    </>
  )
}

function H2({ children }: { children: ReactNode }) {
  return (
    <h2 className="mb-3.5 text-[20px] font-extrabold leading-snug text-ink lg:mb-4 lg:text-[23px]">
      {children}
    </h2>
  )
}

const BODY = 'text-[16.5px] leading-[1.85] text-[#333D4B] lg:text-[17.5px]'

function LeadBox({ label, lines }: { label: string; lines: string[] }) {
  return (
    <div className="rounded-2xl bg-[#F2F7FF] px-5 py-5 lg:px-7 lg:py-6">
      <p className="text-[13px] font-extrabold text-brand lg:text-[14px]">{label}</p>
      <div className="mt-2 space-y-1">
        {lines
          .filter((l) => l.trim())
          .map((l, i) => (
            <p key={i} className="text-[17.5px] font-bold leading-[1.6] text-ink lg:text-[20px]">
              <Rich text={l.trim()} strong="font-extrabold text-brand" />
            </p>
          ))}
      </div>
    </div>
  )
}

function PickBox({ lines }: { lines: string[] }) {
  const p = parsePick(lines)
  const go = () =>
    document
      .getElementById(`post-art-${p.section}-${p.no}`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  return (
    <div className="rounded-2xl bg-[#F2F7FF] px-5 py-5 lg:px-7 lg:py-6">
      <p className="text-[13px] font-extrabold text-brand lg:text-[14px]">오늘의 추천 기사</p>
      <p className="mt-2 text-[17.5px] font-bold leading-[1.6] text-ink lg:text-[20px]">{p.text}</p>
      {p.section && p.no && (
        <button
          onClick={go}
          className="mt-3 inline-flex items-center gap-0.5 rounded-full bg-white px-3 py-1.5 text-[13px] font-bold text-brand shadow-card"
        >
          {p.section} {p.no}번 기사 보기
          <ChevronRight size={14} />
        </button>
      )}
    </div>
  )
}

const UP = 'text-[#E5484D]'
const DOWN = 'text-[#3182F6]'

function Change({ c, className = '' }: { c: string; className?: string }) {
  const down = c.startsWith('-')
  return (
    <span className={`font-bold tabular-nums ${down ? DOWN : UP} ${className}`}>
      {down ? '▼' : '▲'}
      {c.replace(/^[+-]/, '')}
    </span>
  )
}

/**
 * 오늘의 숫자 — 지수·종목·환율을 한눈에.
 * 폰(2026-12-01 결영: "폰 가독성이 좀 떨어지는 듯"): 큰 칸 대신 증권 앱처럼 한 줄에 하나 — 이름 왼쪽, 숫자 오른쪽.
 * PC는 칸.
 */
function StatBoard({ rows }: { rows: StatRow[] }) {
  return (
    <section>
      <H2>오늘의 숫자</H2>
      <div className="overflow-hidden rounded-2xl border border-line lg:hidden">
        {rows.map((r, i) => (
          <div key={i}>
            {r.label && (
              <p className="border-t border-line bg-bg px-4 py-1.5 text-[12.5px] font-bold text-cap first:border-t-0">
                {r.label}
              </p>
            )}
            {r.items.map((s, j) => (
              <div
                key={j}
                className={`flex items-baseline justify-between gap-3 px-4 py-2.5 ${
                  i > 0 && j === 0 && !r.label ? 'border-t border-line' : ''
                } ${j > 0 ? 'border-t border-line/60' : ''}`}
              >
                <span className="min-w-0 text-[15px] font-semibold text-ink">
                  {s.name}
                  {s.note && (
                    <span className="ml-1 text-[12px] font-normal text-cap">{s.note}</span>
                  )}
                </span>
                <span className="shrink-0 text-right text-[15px]">
                  {s.value && <span className="font-bold tabular-nums text-ink">{s.value}</span>}
                  {s.change && (
                    <Change c={s.change} className={s.value ? 'ml-2 text-[14px]' : ''} />
                  )}
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="hidden space-y-4 lg:block">
        {rows.map((r, i) => (
          <div key={i}>
            {r.label && <p className="mb-2 text-[13px] font-bold text-cap">{r.label}</p>}
            <div
              className={`grid gap-2 ${
                r.items.some((s) => s.value)
                  ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'
                  : 'grid-cols-3 lg:grid-cols-4'
              }`}
            >
              {r.items.map((s, j) => (
                <div key={j} className="min-w-0 rounded-xl bg-bg px-3 py-2.5 lg:px-3.5 lg:py-3">
                  <p className="truncate text-[12.5px] font-semibold text-sub">{s.name}</p>
                  {s.value && (
                    <p className="mt-0.5 text-[16px] font-extrabold tabular-nums text-ink">
                      {s.value}
                    </p>
                  )}
                  {s.change && (
                    <p
                      className={`${s.value ? 'text-[13px]' : 'mt-0.5 text-[16px]'} font-extrabold tabular-nums ${
                        s.change.startsWith('-') ? DOWN : UP
                      }`}
                    >
                      {s.change.startsWith('-') ? '▼' : '▲'} {s.change.replace(/^[+-]/, '')}
                    </p>
                  )}
                  {s.note && <p className="mt-0.5 text-[11px] text-cap">{s.note}</p>}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

function Section({
  section,
  blocks,
  articles,
  meta,
}: {
  section: PostSection
  blocks: DetailBlock[]
  articles: Article[]
  meta: Record<string, NewsMeta>
}) {
  const { kind, title, lines } = section
  if (kind === 'word') return <WordCard lines={lines} title={title} />
  if (kind === 'detail')
    return blocks.length ? (
      <section>
        <H2>원문 자세히 보기</H2>
        <DetailBlocks blocks={blocks} />
      </section>
    ) : null
  if (kind === 'news')
    return (
      <section>
        <H2>{title}</H2>
        <ul className="divide-y divide-line border-y border-line">
          {articles.map((a, i) => (
            <ArticleItem key={a.id} article={a} no={i + 1} meta={meta[a.url]} />
          ))}
        </ul>
      </section>
    )
  if (kind === 'text' && !title)
    // 머리 없는 옛 글·소식 — 줄바꿈 그대로, 기사 주소는 '기사 보기'
    return (
      <p className={`whitespace-pre-line break-words ${BODY}`}>
        <Linked text={lines.join('\n')} />
      </p>
    )
  return (
    <section>
      <H2>{title}</H2>
      <div className="space-y-4">
        {paragraphs(lines).map((p, i) => (
          <p key={i} className={`break-words ${BODY}`}>
            {/https?:\/\//.test(p) ? <Linked text={p} /> : <Rich text={p} />}
          </p>
        ))}
      </div>
    </section>
  )
}

function Linked({ text }: { text: string }) {
  return (
    <>
      {linkify(text).map((s, i) =>
        s.type === 'link' ? (
          <a
            key={i}
            href={s.href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-brand underline underline-offset-2"
          >
            기사 보기
          </a>
        ) : (
          <Fragment key={i}>{s.text}</Fragment>
        ),
      )}
    </>
  )
}

function WordCard({ lines, title }: { lines: string[]; title: string }) {
  const [term, ...rest] = lines.map((l) => l.trim()).filter(Boolean)
  if (!term) return null
  return (
    <section className="rounded-2xl bg-[#FCE6EE] px-5 py-5 lg:px-7 lg:py-6">
      <p className="text-[13px] font-extrabold text-[#C2406E] lg:text-[14px]">
        {title || '오늘의 단어'}
      </p>
      <p className="mt-1.5 text-[22px] font-extrabold text-ink lg:text-[24px]">{term}</p>
      <div className="mt-2 space-y-1.5">
        {rest.map((l, i) => (
          <p key={i} className="text-[15.5px] leading-[1.75] text-[#333D4B] lg:text-[16.5px]">
            <Rich text={l} />
          </p>
        ))}
      </div>
    </section>
  )
}

function DetailBlocks({ blocks }: { blocks: DetailBlock[] }) {
  return (
    <div className="space-y-2.5">
      {blocks.map((b, i) => {
        if (b.t === 'h3')
          return (
            <h3
              key={i}
              className="flex gap-2.5 pt-4 text-[17px] font-extrabold leading-[1.5] text-ink first:pt-0 lg:text-[18.5px]"
            >
              <span className="mt-[3px] flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ink text-[12.5px] text-white">
                {b.no}
              </span>
              <span>{b.text}</span>
            </h3>
          )
        if (b.t === 'li')
          return (
            <div key={i} className="flex gap-2 pl-1">
              <span className="mt-[11px] h-[5px] w-[5px] shrink-0 rounded-full bg-cap" />
              <div className="min-w-0">
                <p className="text-[15.5px] leading-[1.75] text-[#333D4B] lg:text-[16.5px]">
                  {b.label && <b className="mr-1.5 font-extrabold text-ink">{b.label}</b>}
                  <Rich text={b.text} />
                </p>
                {b.subs.map((s, j) => (
                  <p
                    key={j}
                    className="mt-1 rounded-lg bg-bg px-3 py-1.5 text-[14.5px] leading-[1.65] text-sub lg:text-[15px]"
                  >
                    <span className="mr-1 font-bold text-brand">→</span>
                    <Rich text={s} />
                  </p>
                ))}
              </div>
            </div>
          )
        return (
          <p key={i} className="text-[15.5px] leading-[1.75] text-[#333D4B] lg:text-[16.5px]">
            <Rich text={b.text} />
          </p>
        )
      })}
    </div>
  )
}

function ArticleItem({ article, no, meta }: { article: Article; no: number; meta?: NewsMeta }) {
  return (
    <li id={`post-art-${article.section}-${no}`} className="scroll-mt-24">
      <a
        href={article.url}
        target="_blank"
        rel="noopener noreferrer"
        className="flex gap-3.5 py-4 lg:gap-5 lg:py-5"
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-[12.5px] font-bold text-cap">
            {no}번
            {article.pick && (
              <span className="rounded-full bg-brand px-2 py-px text-[11px] text-white">추천</span>
            )}
          </span>
          <span className="mt-1 block text-[16.5px] font-bold leading-[1.5] text-ink lg:text-[18px]">
            {article.headline}
          </span>
          {article.note && (
            <span className="mt-1.5 block text-[14.5px] leading-snug text-sub lg:text-[15px]">
              <span className="mr-1 font-bold text-brand">→</span>
              <Rich text={article.note} />
            </span>
          )}
          <span className="mt-2 flex items-center gap-1 text-[12.5px] text-cap">
            {meta?.press ? `${meta.press} · ` : ''}기사 보기
            <ExternalLink size={12} />
          </span>
        </span>
        {meta?.image && (
          <img
            src={sizedImage(meta.image, 300)}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            className="h-[76px] w-[76px] flex-none rounded-xl bg-line object-cover lg:h-[96px] lg:w-[128px]"
          />
        )}
      </a>
    </li>
  )
}

/** 글 끝 — 오늘의 경제 다른 글 4개 */
export function OtherPosts({ currentId, base }: { currentId: string; base: string }) {
  const [posts, setPosts] = useState<Post[]>([])
  useEffect(() => {
    let live = true
    fetchPosts(10)
      .then((ps) => live && setPosts(ps))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])
  const others = posts.filter((p) => p.id !== currentId && p.kind !== 'notice').slice(0, 4)
  if (!others.length) return null
  return (
    <section className="mt-8">
      <h2 className="px-1 text-[19px] font-extrabold text-ink lg:text-[21px]">
        오늘의 경제 다른 글
      </h2>
      <ul className="mt-3 divide-y divide-line overflow-hidden rounded-card bg-card shadow-card">
        {others.map((p) => (
          <li key={p.id}>
            <Link to={`${base}/${p.id}`} className="block px-5 py-4 active:bg-bg">
              <span className="text-[12px] font-bold text-cap">
                {POST_KIND_LABEL[p.kind]} · {shareDay(p.postDate)}
              </span>
              <span className="mt-0.5 block text-[16px] font-bold text-ink">{p.title}</span>
              <span className="mt-0.5 line-clamp-1 block text-[13.5px] text-sub">
                {postSummary(p.body)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
