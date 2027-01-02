import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { ArrowRight, ChevronRight, ExternalLink } from 'lucide-react'
import ShareArticle, { ShareHero, ShareSection } from '../components/ShareArticle'
import SiteLink from '../components/SiteLink'
import {
  cachedColumn,
  cafeArticleUrl,
  columnOf,
  fetchColumn,
  type ColumnBlock,
  type ColumnBody,
  type Marks,
  type Segs,
} from '../lib/columns'
import { shareFullDay } from '../lib/shares'
import { BOOK_PAGE, FREE_EBOOK_PAGE, payHidden } from '../lib/groble'
import { appRouteOf, siteFile } from '../lib/site'
import { useColumnsLive } from '../lib/columnsLive'
import { cell, glue, neat, tie } from '../lib/lineBreak'

/**
 * 결영이네 칼럼 한 편 (2026-12-01, 카페 「결영 X 머니그랩 게시판」에서 옮김).
 * 카페 글마다 달랐던 모양(【 1 】·1.·글자 크기)을 자료 나눔 글 틀 하나로 맞춘다 —
 * 맨 위(분류·제목·한 줄·표지) → 들어가는 말 → 번호 칸마다 소제목 → 정리하면 상자 → 다른 자료.
 */
export default function Column() {
  const { id: raw = '' } = useParams()
  const id = Number(raw)
  // 아이폰 앱: 앱을 낸 뒤 올린 칼럼은 목록을 받아 온 뒤에야 찾을 수 있다 (lib/columnsLive.ts)
  useColumnsLive((s) => s.v)
  const ready = useColumnsLive((s) => s.ready)
  const meta = columnOf(id)
  const [got, setGot] = useState<{ id: number; body: ColumnBody | null }>()
  // 칼럼에서 칼럼으로 넘어가면 앞 글 본문이 새 제목 아래 잠깐 보이지 않게 번호를 같이 본다
  const body = got?.id === id ? got.body : cachedColumn(id)

  useEffect(() => {
    if (!meta || cachedColumn(id)) return
    let live = true
    fetchColumn(id)
      .then((b) => live && setGot({ id, body: b }))
      .catch(() => live && setGot({ id, body: null }))
    return () => {
      live = false
    }
  }, [id, meta])

  if (!meta) return ready ? <Navigate to="/share?t=칼럼" replace /> : null

  const kicker = meta.writer === '머니그랩' ? '모아불리 머니그랩 칼럼' : '모아불리 칼럼'
  const parts = body ? split(body.blocks) : { intro: [], sections: [], sum: [] }
  const { sections, sum } = parts
  // 맨 위 한 줄(sub)은 들어가는 말 첫 문단으로 만들었다 — 겹치지 않게 뺀다
  const intro = dropLead(parts.intro, meta.sub)
  const related = (body?.related ?? []).filter((r) => !payHidden() || !/^\/(book|oneteam|consult)\//.test(r.to))

  return (
    <ShareArticle
      kind="guide"
      hero={<ShareHero kicker={kicker} title={neat(meta.title)} lead={neat(meta.sub)} />}
      toc={sections.map((s, i) => ({ no: i + 1, title: s.title }))}
      skip={related.map((r) => r.to.replace(/\/+$/, ''))}
      sources={
        <>
          {meta.source === 'moabuli' ? (
            // 2026-12-02부터 원고를 받아 모아불리에 바로 올린 글 — 카페 원문이 없다
            <p>
              모아불리 칼럼 「{meta.board}」 · {shareFullDay(meta.date)}
            </p>
          ) : (
            <p>
              원문: 결영이네 카페 「{meta.board}」 게시판 · {shareFullDay(meta.date)} ·{' '}
              <a
                href={cafeArticleUrl(meta.id)}
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-2"
              >
                카페에서 보기
              </a>
            </p>
          )}
          <p className="mt-1">
            글을 쓴 날 기준의 숫자예요. 특정 종목·상품을 사고팔라는 권유가 아니에요.
          </p>
        </>
      }
    >
      {body === undefined && (
        // 글이 올 때까지 화면 높이만큼 비워 둔다 — 아래 공유·상담 칸이 먼저 보였다가 밀려났다 (2027-01-02)
        <div className="flex min-h-screen items-start justify-center py-16">
          <div className="h-7 w-7 animate-spin rounded-full border-[3px] border-line border-t-brand" />
        </div>
      )}
      {body === null && (
        <div className="rounded-card bg-card px-5 py-6 shadow-card">
          <p className="text-[15px] text-sub">
            글을 불러오지 못했어요. 잠시 뒤에 다시 열어 주세요.
          </p>
          {meta.source !== 'moabuli' && (
            <a
              href={cafeArticleUrl(meta.id)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-block text-[14px] font-bold text-brand"
            >
              카페에서 보기
            </a>
          )}
        </div>
      )}
      {body && (
        <>
          {(body.series || intro.length > 0) && (
            <section className="rounded-card bg-card px-5 py-6 shadow-card lg:px-8 lg:py-8">
              {body.series && (
                <p className="mb-4 inline-block rounded-full bg-brand/10 px-3 py-1 text-[13px] font-bold text-brand">
                  {body.series}
                </p>
              )}
              <Blocks blocks={intro} />
            </section>
          )}
          {sections.map((s, i) => (
            <ShareSection key={i} no={i + 1} title={neat(s.title)}>
              <Blocks blocks={s.blocks} />
            </ShareSection>
          ))}
          {sum.map((b, i) => (
            <SumBox key={i} title={b.title} items={b.items} m={b} />
          ))}
          {!!body.faq?.length && <Faq items={body.faq} />}
          {related.length > 0 && <Related items={related} />}
          {/* 본문에 전자책 링크가 없는 칼럼도 글 끝에 책 배너 (2026-12-15 결영) */}
          {!body.blocks.some((b) => b.t === 'link' && isEbookLink(b.url)) && (
            <div className="lg:max-w-[760px]">
              <EbookBanner />
            </div>
          )}
        </>
      )}
    </ShareArticle>
  )
}

/** 많이 묻는 질문 (2027-01-02 검색 개선) — 접지 않고 답까지 바로 보이게 */
function Faq({ items }: { items: NonNullable<ColumnBody['faq']> }) {
  return (
    <section className="rounded-card bg-card px-5 py-6 shadow-card lg:px-8 lg:py-7">
      <h2 className="text-[19px] font-extrabold text-ink lg:text-[21px]">많이 묻는 질문</h2>
      <div className="mt-4 divide-y divide-line">
        {items.map((f) => (
          <div key={f.q} className="py-4 first:pt-0 last:pb-0">
            <h3 className="text-[16.5px] font-bold leading-[1.55] text-ink lg:text-[17px]">{neat(f.q)}</h3>
            <p className="mt-1.5 text-[16px] leading-[1.75] text-[#333D4B] lg:text-[16.5px]">{neat(f.a)}</p>
          </div>
        ))}
      </div>
    </section>
  )
}

/** 이어서 읽기 (2027-01-02 검색 개선) — 글마다 고른 2~3편 */
function Related({ items }: { items: NonNullable<ColumnBody['related']> }) {
  return (
    <section className="rounded-card bg-card px-5 pb-2 pt-6 shadow-card lg:px-8 lg:pt-7">
      <h2 className="text-[19px] font-extrabold text-ink lg:text-[21px]">이어서 읽기</h2>
      <ul className="mt-2 divide-y divide-line">
        {items.map((r) => (
          <li key={r.to}>
            <SiteLink
              to={r.to}
              className="flex items-center justify-between gap-3 py-4 text-[16px] font-bold leading-snug text-ink active:opacity-60"
            >
              <span className="min-w-0">{neat(r.title)}</span>
              <ChevronRight size={18} className="shrink-0 text-cap" />
            </SiteLink>
          </li>
        ))}
      </ul>
    </section>
  )
}

type Sum = Extract<ColumnBlock, { t: 'sum' }>

/** 들어가는 말(첫 소제목 앞) · 소제목 칸들 · 정리하면 상자(맨 끝으로) */
export function split(blocks: ColumnBlock[]) {
  const intro: ColumnBlock[] = []
  const sections: { title: string; blocks: ColumnBlock[] }[] = []
  const sum: Sum[] = []
  for (const b of blocks) {
    if (b.t === 'sum') {
      sum.push(b)
      continue
    }
    if (b.t === 'h') {
      sections.push({ title: b.text, blocks: [] })
      continue
    }
    if (sections.length) sections[sections.length - 1].blocks.push(b)
    else intro.push(b)
  }
  return { intro, sections, sum }
}

const norm = (s: string) => s.replace(/\s+/g, ' ').trim()

/** 앞 문단들을 이은 글이 sub와 똑같으면 그 문단들을 뺀다 (sub가 '…'로 잘렸으면 그대로) */
export function dropLead(intro: ColumnBlock[], sub: string): ColumnBlock[] {
  const target = norm(sub)
  let acc = ''
  let k = 0
  while (k < intro.length) {
    const b = intro[k]
    if (b.t !== 'p') break
    const next = norm(`${acc} ${b.s.join('')}`)
    if (!target.startsWith(next)) break
    acc = next
    k++
  }
  return k > 0 && acc === target ? intro.slice(k) : intro
}

/** 짝수 칸 보통, 홀수 칸 굵게 + 빨간펜·형광펜(m) */
function Rich({ s, m }: { s: Segs; m?: Marks }) {
  const shown = tie(s)
  return (
    <>
      {s.map((t, i) =>
        i % 2 ? (
          <b key={i} className="font-bold text-ink">
            {paint(t, m, shown[i])}
          </b>
        ) : (
          <Fragment key={i}>{paint(t, m, shown[i])}</Fragment>
        ),
      )}
    </>
  )
}

const HL = { background: 'linear-gradient(transparent 55%, #FFE666 55%)' }

/**
 * 글귀가 나오는 자리만 빨간 글씨(red)·노란 형광펜(hl)으로 칠한다 — 앞에서부터, 같은 자리면 긴 글귀 먼저.
 * 자리는 원고 글자(t)로 찾고, 화면에는 줄바꿈을 다듬은 글자(shown, 길이가 같다)를 그린다.
 */
function paint(t: string, m: Marks | undefined, shown: string): ReactNode {
  const all: [string, 'red' | 'hl'][] = [
    ...(m?.red ?? []).map((p) => [p, 'red'] as [string, 'red']),
    ...(m?.hl ?? []).map((p) => [p, 'hl'] as [string, 'hl']),
  ].filter(([p]) => p)
  if (!all.length) return glue(shown)
  const out: ReactNode[] = []
  let rest = t
  const cut = (from: number, to?: number) => {
    const at = t.length - rest.length
    return glue(shown.slice(at + from, to === undefined ? undefined : at + to))
  }
  while (rest) {
    let best: [number, string, 'red' | 'hl'] | null = null
    for (const [p, kind] of all) {
      const at = rest.indexOf(p)
      if (at >= 0 && (!best || at < best[0] || (at === best[0] && p.length > best[1].length)))
        best = [at, p, kind]
    }
    if (!best) {
      out.push(cut(0))
      break
    }
    const [at, p, kind] = best
    if (at) out.push(cut(0, at))
    out.push(
      kind === 'red' ? (
        <span key={out.length} className="font-bold text-[#E03131]">
          {cut(at, at + p.length)}
        </span>
      ) : (
        <mark key={out.length} className="rounded-[2px] bg-transparent text-inherit" style={HL}>
          {cut(at, at + p.length)}
        </mark>
      ),
    )
    rest = rest.slice(at + p.length)
  }
  return <>{out}</>
}

const BODY = 'text-[16.5px] leading-[1.85] text-[#333D4B] lg:text-[17px]'

function Blocks({ blocks }: { blocks: ColumnBlock[] }) {
  return (
    <div className="space-y-5">
      {blocks.map((b, i) => (
        <Block key={i} b={b} />
      ))}
    </div>
  )
}

function Block({ b }: { b: ColumnBlock }): ReactNode {
  switch (b.t) {
    case 'p':
      return b.em ? (
        <p className="border-l-[3px] border-brand pl-3.5 text-[17.5px] font-bold leading-[1.7] text-ink lg:text-[18.5px]">
          {neat(b.s.join(''))}
        </p>
      ) : (
        <p className={`break-words ${BODY}`}>
          <Rich s={b.s} m={b} />
        </p>
      )
    case 'list':
      return (
        <ol className="space-y-2.5">
          {b.items.map((s, i) => (
            <li key={i} className={`flex gap-2.5 ${BODY}`}>
              <span className="mt-[5px] flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ink text-[12.5px] font-bold text-white">
                {i + 1}
              </span>
              <span className="min-w-0 break-words">
                <Rich s={s} m={b} />
              </span>
            </li>
          ))}
        </ol>
      )
    case 'box':
      return (
        <div className="space-y-1.5 rounded-2xl bg-bg px-4 py-4 lg:px-5">
          {b.lines.map((l, i) =>
            // 첫 줄이 "점도표"처럼 짧은 이름이면 상자 제목으로
            i === 0 && b.lines.length > 1 && l.length <= 14 ? (
              <p key={i} className="text-[15.5px] font-extrabold text-ink lg:text-[16px]">
                {neat(l)}
              </p>
            ) : (
              <p key={i} className="text-[15.5px] leading-[1.75] text-[#333D4B] lg:text-[16px]">
                {neat(l)}
              </p>
            ),
          )}
        </div>
      )
    case 'table':
      return (
        <div className="-mx-1 overflow-x-auto">
          <table className="w-full min-w-[480px] border-collapse text-left text-[14px] leading-relaxed">
            <thead>
              <tr>
                {b.rows[0].map((c, i) => (
                  <th
                    key={i}
                    className="whitespace-pre-line border-b-2 border-ink px-2.5 py-2 font-bold text-ink"
                  >
                    {cell(c)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.rows.slice(1).map((r, i) => (
                <tr key={i} className="border-b border-line">
                  {r.map((c, j) => (
                    <td
                      key={j}
                      className={`whitespace-pre-line px-2.5 py-2.5 align-top ${j === 0 ? 'font-semibold text-ink' : 'text-[#333D4B]'}`}
                    >
                      {cell(c)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
    case 'img':
      return (
        <figure>
          <img
            // src보다 먼저 — 미리 그려 둔 글을 이어받을 때 src가 앞서면 우리 주소를 달고 그림을 달라고 해서 네이버가 안 준다
            referrerPolicy="no-referrer"
            loading="lazy"
            src={siteFile(b.src)}
            alt={b.cap ?? ''}
            className="w-full rounded-xl border border-line"
          />
          {b.cap && <figcaption className="mt-1.5 text-[13px] text-cap">{neat(b.cap)}</figcaption>}
        </figure>
      )
    case 'flow':
      return (
        <div className="flex flex-col items-center gap-1.5 rounded-2xl bg-[#F2F7FF] px-4 py-5">
          {b.steps.map((s, i) =>
            /^[↓→＋+=↑]$/.test(s) ? (
              <span key={i} className="text-[18px] font-bold text-brand">
                {s === '→' ? '↓' : s}
              </span>
            ) : (
              <span
                key={i}
                className="rounded-xl bg-white px-4 py-2 text-center text-[15.5px] font-bold text-ink shadow-card"
              >
                {neat(s)}
              </span>
            ),
          )}
        </div>
      )
    case 'link':
      if (isEbookLink(b.url)) return <EbookBanner />
      if (appRouteOf(b.url))
        return (
          <SiteLink
            to={new URL(b.url).pathname}
            className="flex items-center justify-between gap-3 rounded-2xl border border-line px-4 py-3.5 text-[14.5px] font-bold text-ink hover:bg-bg"
          >
            <span className="min-w-0 truncate">{b.title}</span>
            <ChevronRight size={16} className="shrink-0 text-cap" />
          </SiteLink>
        )
      return (
        <a
          href={b.url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between gap-3 rounded-2xl border border-line px-4 py-3.5 text-[14.5px] font-bold text-ink hover:bg-bg"
        >
          <span className="min-w-0 truncate">{b.title}</span>
          <ExternalLink size={15} className="shrink-0 text-cap" />
        </a>
      )
    default:
      return null
  }
}

function SumBox({ title, items, m }: { title: string; items: Segs[]; m?: Marks }) {
  return (
    <section className="rounded-card bg-[#F2F7FF] px-5 py-6 lg:px-8 lg:py-7">
      <h2 className="text-[19px] font-extrabold text-ink lg:text-[21px]">
        {/정리/.test(title) ? '정리하면' : neat(title)}
      </h2>
      <ol className="mt-4 space-y-3">
        {items.map((s, i) => (
          <li
            key={i}
            className="flex gap-2.5 text-[16px] leading-[1.7] text-[#333D4B] lg:text-[16.5px]"
          >
            <span className="mt-[3px] flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand text-[12.5px] font-bold text-white">
              {i + 1}
            </span>
            <span className="min-w-0 break-words">
              <Rich s={s} m={m} />
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}

/** 무료 전자책 「통장 합치지 마세요, 돈관리는 함께 하세요」 구글 드라이브 파일 (예전 칼럼 본문 링크도 이 주소) */
const EBOOK_FILE = '1j_ylYjleIsb6Dsvu3LoAzkDEHJixVDJ8'
/** 원고에 예전 무료 전자책 주소(드라이브·그로블)가 있어도 책 배너로 보여 준다 */
const isEbookLink = (url: string) =>
  url.includes(BOOK_PAGE) || url.includes(EBOOK_FILE) || url.includes(FREE_EBOOK_PAGE)

/** 책 「통장 안 합친 신혼부부입니다」 — 전자책 링크는 모두 moabuli.com/book 으로 (2026-12-31 결영) */
const BOOK = {
  url: BOOK_PAGE,
  cover: ['통장', '안 합친', '신혼부부'],
  label: '결영이네 책',
  name: '통장 안 합친 신혼부부입니다',
  button: '책 보러 가기',
}
/** 아이폰 앱은 결제 버튼이 있는 책 페이지로 보내지 않으려고(애플 심사 3.1) 무료 전자책을 그대로 보여 준다 */
const FREE_EBOOK: typeof BOOK = {
  url: `https://drive.google.com/file/d/${EBOOK_FILE}/view`,
  cover: ['통장', '합치지', '마세요'],
  label: '무료 전자책',
  name: '통장 합치지 마세요, 돈관리는 함께 하세요',
  button: '무료로 받기',
}

/** 책 배너 (2026-12-15 결영: "더 큰 배너로", "직사각형으로", 문구 "부부 통장 관리의 모든 것 한번에 보기") */
export function EbookBanner() {
  const book = payHidden() ? FREE_EBOOK : BOOK
  return (
    <a
      href={book.url}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex items-center gap-3 rounded-[4px] bg-brand px-4 py-5 text-white transition hover:brightness-105 min-[390px]:gap-4 min-[390px]:px-5 lg:gap-6 lg:px-7"
    >
      <span
        aria-hidden
        className="flex h-[78px] w-[58px] shrink-0 flex-col justify-between rounded-[2px] bg-white px-2 max-[350px]:hidden py-2.5 shadow-[3px_4px_0_rgba(0,0,0,0.18)] lg:h-[88px] lg:w-[66px]"
      >
        <span className="h-1 w-6 bg-brand" />
        <span className="text-[10px] font-extrabold leading-[1.3] text-ink lg:text-[11px]">
          {book.cover.map((line) => (
            <span key={line} className="block whitespace-nowrap">
              {line}
            </span>
          ))}
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="text-[12px] font-bold">{book.label}</span>
        <span className="mt-0.5 block break-keep text-[17px] font-extrabold leading-[1.35] sm:text-[18px] lg:text-[20px]">
          부부 통장 관리의<br />
          모든 것 한번에 보기
        </span>
        <span className="mt-1 block truncate text-[11.5px] min-[390px]:text-[12.5px] lg:text-[13.5px]">
          {book.name}
        </span>
      </span>
      <span className="hidden shrink-0 items-center gap-1 rounded-[3px] bg-white px-4 py-2.5 text-[14px] font-bold text-brand sm:inline-flex">
        {book.button}
        <ArrowRight size={15} className="transition group-hover:translate-x-0.5" />
      </span>
      <ArrowRight size={20} className="shrink-0 sm:hidden" />
    </a>
  )
}
