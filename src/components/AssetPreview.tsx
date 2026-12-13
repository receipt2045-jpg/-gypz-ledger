import { useMemo } from 'react'
import AssetGlance from './AssetGlance'
import { assetSeries } from '../lib/assetGlance'
import { buildSeed } from '../seed'

/** 자산 화면 미리보기 — 샘플 가계부 숫자로 실제 화면을 그대로 그려 줄여 보여준다(사진 대신).
 * 오늘의 경제 맨 아래, 연말정산 맨 아래(2026-12-14)에서 같이 쓴다. */
export default function AssetPreview() {
  const seed = useMemo(() => buildSeed(), [])
  const last = seed.snapshots[seed.snapshots.length - 1]
  const series = assetSeries(seed.snapshots, last.ym, 5)
  return (
    <div
      className="relative mt-4 h-[300px] overflow-hidden rounded-[18px] border border-line bg-bg"
      role="img"
      aria-label="모아불리 자산 화면 예시"
    >
      <div className="pointer-events-none w-[125%] origin-top-left scale-[0.8] p-4" aria-hidden>
        <p className="mb-3 px-1 text-[18px] font-bold text-ink">우리집 자산</p>
        <AssetGlance
          items={last.items}
          picked={null}
          owners={['남편', '아내', '공동']}
          ym={last.ym}
          series={series}
        />
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-white to-transparent" />
      <span className="absolute right-2.5 top-2.5 rounded-full bg-white/90 px-2 py-0.5 text-[10.5px] font-bold text-cap">
        예시 화면
      </span>
    </div>
  )
}
