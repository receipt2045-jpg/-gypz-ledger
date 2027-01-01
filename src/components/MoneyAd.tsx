import { useNavigate } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { openShare } from './ShareMore'
import { COLLAB_EMAIL, COLLAB_URL, adOfDay } from '../lib/shareOffers'
import { payHidden } from '../lib/groble'

/**
 * 돈 공부 광고 자리 (2026-12-01 결영: "광고 받을 자리도 남겨주고").
 * band = 칸 사이 가로 띠, box = PC 오른쪽 네모(따라 내려옴).
 * 협찬이 들어오기 전엔 우리 안내(AD_SLOTS — 지금은 1:1 상담)를 싣는다. 협찬은 AD_SLOTS에 한 줄.
 */
export default function MoneyAd({ variant }: { variant: 'band' | 'box' }) {
  const navigate = useNavigate()
  const ad = adOfDay()
  // 아이폰 앱: 결제를 앱 밖에서 받는 상담 광고는 싣지 않는다 (2026-12-21, 심사 3.1.1). 협찬 광고는 그대로 보인다
  if (ad.id === 'consult' && payHidden()) return null
  const go = () => (ad.to ? openShare(navigate, ad.to) : window.open(ad.href, '_blank', 'noopener'))
  const tag = (
    <span className="shrink-0 rounded border border-line px-1.5 py-px text-[10.5px] font-bold text-cap">
      광고
    </span>
  )

  if (variant === 'band')
    return (
      <aside aria-label="광고" className="rounded-xl border border-line bg-white px-4 py-3.5">
        <button onClick={go} className="flex w-full items-center gap-3 text-left active:opacity-70">
          {tag}
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-bold leading-snug text-ink">{ad.title}</span>
            <span className="mt-0.5 block text-[12px] leading-snug text-sub">{ad.sub}</span>
          </span>
          <span className="flex shrink-0 items-center text-[12.5px] font-bold text-ink">
            {ad.cta}
            <ChevronRight size={14} />
          </span>
        </button>
      </aside>
    )

  return (
    <aside aria-label="광고" className="rounded-xl border border-line bg-white px-4 py-4">
      <div className="flex items-center justify-between">
        {tag}
        <a href={COLLAB_URL} className="text-[11.5px] text-cap underline underline-offset-2">
          광고·협업 문의 · {COLLAB_EMAIL}
        </a>
      </div>
      <p className="mt-3 text-[12px] font-bold text-[#8A6A3D]">{ad.kicker}</p>
      <p className="mt-0.5 text-[16px] font-extrabold leading-snug text-ink">{ad.title}</p>
      <p className="mt-1 text-[13px] leading-relaxed text-sub">{ad.sub}</p>
      <button
        onClick={go}
        className="mt-3.5 flex w-full items-center justify-center gap-0.5 rounded-btn bg-ink py-2.5 text-[13.5px] font-bold text-white active:opacity-90"
      >
        {ad.cta}
        <ChevronRight size={15} />
      </button>
    </aside>
  )
}
