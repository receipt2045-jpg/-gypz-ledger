import { useLocation, useNavigate } from 'react-router-dom'
import { ChevronRight, ExternalLink } from 'lucide-react'
import { shareOfPath } from '../lib/shareViews'
import { AD_SLOTS, COUPANG_DISCLOSURE, offerFor, picksFor } from '../lib/shareOffers'
import { shareFormat, type ShareItem } from '../lib/shares'
import { payHidden } from '../lib/groble'

/**
 * 자료 글 맨 끝 수익 칸 (2026-11-30, 결영: 원팀·쿠팡·광고칸·상담).
 * 내집마련 → 1:1 상담 / 재테크 → 아무것도 안 붙인다(바로 아래 원팀 카드가 있다) / 그 밖 → 쿠팡 상품
 * 칼럼은 늘 1:1 상담 + (쿠팡 분류면) 쿠팡 상품
 */
export default function ShareOffer() {
  const { pathname } = useLocation()
  const item = shareOfPath(pathname)
  if (!item) return null
  const offer = offerFor(item)
  // 아이폰 앱: 상담 광고는 싣지 않는다 (2026-12-21, 심사 3.1.1 — 결제를 앱 밖에서 받는 상품)
  if (payHidden()) return offer === 'coupang' ? <CoupangPicks item={item} /> : null
  // 칼럼은 분류와 상관없이 늘 1:1 상담 홍보를 붙인다 — 재테크·절약 칼럼엔 아무 광고가 없었다
  // (2026-12-15 결영: "오늘 올라간 칼럼에는 광고 문구가 안 보이던데"). 쿠팡 상품이 있으면 그 아래에.
  if (shareFormat(item) === '칼럼')
    return (
      <div className="space-y-4 lg:space-y-6">
        <ConsultOffer />
        {offer === 'coupang' && <CoupangPicks item={item} />}
      </div>
    )
  if (offer === 'consult') return <ConsultOffer />
  if (offer === 'coupang') return <CoupangPicks item={item} />
  return null
}

/** 상담 광고 — 전자책 배너·원팀 카드와 맞춰 각진 직사각형 (2026-12-15 결영) */
export function ConsultOffer() {
  const navigate = useNavigate()
  const ad = AD_SLOTS.find((a) => a.id === 'consult')!
  return (
    <section
      aria-label="1:1 상담"
      className="rounded-[4px] border border-line bg-card px-5 py-6 lg:flex lg:items-center lg:justify-between lg:gap-8 lg:px-8"
    >
      <div>
        <p className="text-[13px] font-bold text-brand">{ad.kicker}</p>
        <p className="mt-1 text-[19px] font-extrabold leading-snug text-ink">{ad.title}</p>
        <p className="mt-1 text-[14.5px] leading-relaxed text-sub">{ad.sub}</p>
      </div>
      <button
        onClick={() => {
          navigate('/consult')
          window.scrollTo(0, 0)
        }}
        className="mt-4 flex w-full shrink-0 items-center justify-center gap-0.5 rounded-[3px] bg-brand py-3.5 text-[15px] font-bold text-white active:bg-brand-dark lg:mt-0 lg:w-auto lg:px-7"
      >
        {ad.cta}
        <ChevronRight size={17} />
      </button>
    </section>
  )
}

export function CoupangPicks({ item }: { item?: ShareItem }) {
  const picks = picksFor(item)
  if (picks.length === 0) return null
  const own = picks.some((p) => p.from === item?.slug)
  return (
    <section
      aria-label="결영이네가 고른 상품"
      className="rounded-card bg-card px-5 py-6 shadow-card lg:px-8"
    >
      <p className="text-[19px] font-extrabold text-ink">
        {own ? '이 글에서 고른 것, 한 번에' : '결영이네가 비교해서 고른 것'}
      </p>
      <ul className="mt-3">
        {picks.map((p) => (
          <li key={p.url} className="border-b border-line last:border-b-0">
            <a
              href={p.url}
              target="_blank"
              rel="sponsored noopener noreferrer"
              className="flex items-center gap-3 py-3.5 active:opacity-70"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-bold leading-snug text-ink">{p.name}</span>
                <span className="mt-0.5 block text-[13px] text-sub">
                  {p.note} · <span className="tnum font-semibold text-ink">{p.price}</span>
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-0.5 text-[13px] font-bold text-brand">
                쿠팡에서 보기
                <ExternalLink size={13} />
              </span>
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[12px] leading-relaxed text-cap">
        가격은 11월 쿠팡 기준이라 지금은 다를 수 있어요.
        <br />
        {COUPANG_DISCLOSURE}
      </p>
    </section>
  )
}
