import { useNavigate } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { cardData } from '../../supabase/functions/_shared/newsCard'
import type { Post } from '../lib/posts'

/**
 * 돈 공부 맨 위 '오늘의 경제' (2026-12-01 결영: 목업 "이대로 만들어줘").
 * 그날 마지막 글은 남색 큰 칸(한 줄 정리 + 숫자), 앞선 글은 작은 칸 두 개. 누르면 글 전체로.
 * 한 줄 정리·숫자는 텔레그램 캡처(news-card)와 같은 규칙으로 뽑는다.
 */
export const NAVY = '#1C2A47'
export const IVORY = '#F5EFE4'
const GOLD = '#C9B48A'

const WEEK = '일월화수목금토'
function dayLabel(d: string) {
  const [y, m, day] = d.split('-').map(Number)
  return `${m}월 ${day}일 (${WEEK[new Date(y, m - 1, day).getDay()]})`
}

/** "오후 5시 34분" — 한국 시각 */
function timeLabel(iso: string) {
  const t = new Date(new Date(iso).getTime() + 9 * 3600e3)
  const h = t.getUTCHours()
  return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}시 ${t.getUTCMinutes()}분`
}

function kindLabel(p: Post) {
  if (p.kind === 'news') return '경제 뉴스'
  if (/미국/.test(p.title)) return '미국 마감'
  if (/국내/.test(p.title)) return '국내 마감'
  if (/전망/.test(p.title)) return '이번주 전망'
  return '증시 정리'
}

export function SectionHead({
  title,
  more,
  onMore,
}: {
  title: string
  more?: string
  onMore?: () => void
}) {
  return (
    <div className="flex items-baseline justify-between border-t-[1.5px] border-ink px-0.5 pt-2.5">
      <h2 className="text-[16px] font-extrabold text-ink lg:text-[17px]">{title}</h2>
      {more && (
        <button
          onClick={onMore}
          className="flex items-center text-[12.5px] font-semibold text-sub active:opacity-60"
        >
          {more}
          <ChevronRight size={14} />
        </button>
      )}
    </div>
  )
}

export default function TodayEconomy({ posts }: { posts: Post[] }) {
  const navigate = useNavigate()
  const shown = posts.filter((p) => p.kind !== 'notice')
  if (!shown.length) return null
  const day = shown[0].postDate
  // 그날 글을 올린 순서 거꾸로 — 맨 나중 글이 큰 칸
  const today = shown
    .filter((p) => p.postDate === day)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
  const [lead, ...rest] = today
  const d = cardData({ ...lead, post_date: lead.postDate })
  const open = (p: Post) => navigate(`/info/${p.id}`)

  return (
    <section aria-label="오늘의 경제" className="space-y-2.5">
      <SectionHead
        title={`오늘의 경제 · ${dayLabel(day)}`}
        more="지난 글"
        onMore={() => navigate('/info/archive')}
      />
      <button
        onClick={() => open(lead)}
        className="block w-full rounded-2xl px-5 py-5 text-left active:opacity-90 lg:px-6"
        style={{ background: NAVY }}
      >
        <span className="block text-[11.5px] font-semibold tracking-wide" style={{ color: GOLD }}>
          {kindLabel(lead)} · {timeLabel(lead.createdAt)}
        </span>
        <span
          className="mt-1.5 block text-[18px] font-bold leading-snug lg:text-[20px]"
          style={{ color: IVORY }}
        >
          {d.boxLines[0] ?? lead.title}
        </span>
        {d.boxLines.length > 1 && (
          <span className="mt-1 block text-[13.5px] leading-relaxed text-[#B9C0CF]">
            {d.boxLines.slice(1).join(' ')}
          </span>
        )}
        {d.stats.length > 0 && (
          <span
            className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px]"
            style={{ color: IVORY }}
          >
            {d.stats.slice(0, 4).map((s) => (
              <span key={s.name} className="tabular-nums">
                {s.name} {s.value ?? ''}{' '}
                {s.change && (
                  <b
                    className="font-bold"
                    style={{ color: s.change.startsWith('-') ? '#8FB4F5' : '#F08A8A' }}
                  >
                    {s.change.startsWith('-') ? '▼' : '▲'}
                    {s.change.replace(/^[+-]/, '')}
                  </b>
                )}
              </span>
            ))}
          </span>
        )}
      </button>
      {rest.length > 0 && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {rest.slice(0, 2).map((p) => {
            const c = cardData({ ...p, post_date: p.postDate })
            return (
              <button
                key={p.id}
                onClick={() => open(p)}
                className="rounded-xl border border-line bg-white px-4 py-3 text-left active:bg-bg"
              >
                <span className="block text-[11px] text-cap">
                  {kindLabel(p)} · {p.kind === 'news' ? '추천 기사' : timeLabel(p.createdAt)}
                </span>
                <span className="mt-0.5 line-clamp-2 block text-[13.5px] font-bold leading-snug text-ink">
                  {c.boxLines[0] ?? p.title}
                </span>
              </button>
            )
          })}
        </div>
      )}
    </section>
  )
}
