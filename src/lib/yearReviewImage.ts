import { shareFile } from './native'
import { palette } from './theme'
import { OWNER, PLAN_YEAR, REVIEW_YEAR, type ReviewResult } from './yearReview'

// 부부 연말회고 결과 한 장 (2026-12-27) — 인스타 4:5. 화면에 보이는 그림과 저장되는 그림이 같다.
export const REVIEW_W = 1080
export const REVIEW_H = 1350
const FONT = `"Pretendard Variable", Pretendard, -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", system-ui, sans-serif`
const font = (weight: number, px: number) => `${weight} ${px}px ${FONT}`
const INK = '#191F28'
const CAP = '#8B95A1'

function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
  ctx.fill()
}

/** 칸보다 길면 글씨를 조금 줄이고, 그래도 길면 줄임표 */
function line(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, max: number, weight: number, px: number, color: string) {
  let size = px
  ctx.font = font(weight, size)
  while (ctx.measureText(s).width > max && size > px * 0.8) ctx.font = font(weight, (size -= 1))
  let t = s
  while (t.length > 1 && ctx.measureText(t === s ? s : `${t}…`).width > max) t = t.slice(0, -1)
  ctx.fillStyle = color
  ctx.textAlign = 'left'
  ctx.fillText(t === s ? s : `${t}…`, x, y)
}

export function drawYearReview(canvas: HTMLCanvasElement, r: ReviewResult): void {
  canvas.width = REVIEW_W
  canvas.height = REVIEW_H
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const p = palette()
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, REVIEW_W, REVIEW_H)

  line(ctx, '모아불리 부부 연말회고', 70, 112, 940, 700, 34, p.text)
  line(ctx, `우리 부부 ${REVIEW_YEAR} 결산`, 70, 192, 940, 800, 68, INK)

  r.boxes.forEach((b, i) => {
    const x = 70 + (i % 2) * 480
    const y = 244 + Math.floor(i / 2) * 282
    box(ctx, x, y, 460, 262, 30, p.bg)
    line(ctx, b.title, x + 32, y + 56, 396, 800, 29, p.text)
    if (!b.lines.length) line(ctx, '적지 않았어요', x + 32, y + 112, 396, 500, 32, CAP)
    const gap = b.lines.length > 3 ? 44 : 52
    // 한 칸 안에서는 글씨 크기를 같게 — 제일 긴 줄에 맞춘다
    ctx.font = font(700, 34)
    const widest = Math.max(1, ...b.lines.map((s) => ctx.measureText(s).width))
    const px = Math.max(27, Math.min(34, Math.floor((34 * 396) / widest)))
    b.lines.slice(0, 4).forEach((s, n) => line(ctx, s, x + 32, y + 112 + n * gap, 396, 700, px, INK))
  })

  const [first, ...rest] = r.goals
  box(ctx, 70, 816, 940, 166, 30, p.fill)
  line(ctx, `${PLAN_YEAR}년 첫 번째 목표`, 108, 876, 860, 800, 29, p.text)
  line(ctx, first?.text ?? '아직 정하지 않았어요', 108, 944, 860, 800, 54, p.onBrand)
  rest.slice(0, 4).forEach((g, i) => {
    const y = 1042 + i * 56
    line(ctx, OWNER[g.owner], 74, y, 80, 800, 28, p.text)
    line(ctx, g.text, 160, y, 850, 700, 34, INK)
  })

  ctx.font = font(700, 28)
  ctx.fillStyle = p.text
  ctx.textAlign = 'center'
  ctx.fillText('모아불리  moabuli.com', REVIEW_W / 2, 1304)
}

export async function saveYearReview(r: ReviewResult): Promise<'shared' | 'saved' | 'failed'> {
  await document.fonts?.ready
  const canvas = document.createElement('canvas')
  drawYearReview(canvas, r)
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'))
  if (!blob) return 'failed'
  return shareFile(
    new File([blob], `모아불리-${REVIEW_YEAR}-부부결산.png`, { type: 'image/png' }),
    `우리 부부 ${REVIEW_YEAR} 결산`,
  )
}
