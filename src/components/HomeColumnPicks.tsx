import { useNavigate } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { ShareCover } from './CuteArt'
import { openShare } from './ShareMore'
import { COLUMN_SHARES } from '../lib/columns'
import { useColumnsLive } from '../lib/columnsLive'
import { shareDate } from '../lib/shares'

/**
 * 홈 돈 공부 칼럼 (2026-12-12 결영이네: "남는 부분에 돈공부 칼럼 같은 거 추천해 주면 좋을 듯").
 * PC 홈 왼쪽 칸이 오른쪽보다 짧아 비어 보여서 — 새 칼럼 4편을 썸네일과 함께.
 */
export default function HomeColumnPicks({ count = 4 }: { count?: number }) {
  const navigate = useNavigate()
  useColumnsLive((s) => s.v) // 아이폰 앱이 새 칼럼을 받아 오면 다시 그린다
  const picks = [...COLUMN_SHARES].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, count)
  if (picks.length === 0) return null
  return (
    <section aria-label="돈 공부 칼럼" className="rounded-card bg-card p-4 shadow-card">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[15px] font-bold text-ink">📚 돈 공부 칼럼</h2>
        <button
          onClick={() => openShare(navigate, '/share?t=칼럼')}
          className="flex items-center gap-0.5 text-[12.5px] font-bold text-brand active:opacity-60"
        >
          {COLUMN_SHARES.length}편 모두
          <ChevronRight size={14} />
        </button>
      </div>
      <div className="divide-y divide-line/70">
        {picks.map((c) => (
          <button
            key={c.slug}
            onClick={() => openShare(navigate, c.path)}
            className="flex w-full items-center gap-3 py-2.5 text-left first:pt-0 last:pb-0 active:opacity-70"
          >
            <ShareCover small item={c} className="aspect-[3/2] w-[84px] shrink-0 rounded-lg" />
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 block text-[13.5px] font-bold leading-snug text-ink">
                {c.title}
              </span>
              <span className="mt-0.5 block text-[11.5px] text-cap">
                {c.category} · {shareDate(c.date)}
                {c.minutes ? ` · ${c.minutes}분` : ''}
              </span>
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}
