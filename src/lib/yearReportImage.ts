import { shareFile } from './native'
import { abbreviateKRW } from './format'
import { palette } from './theme'
import { cutTotal, goalPct, reportTitle, savingPct } from './yearGoal'
import type { YearGoal } from '../types'

// 새해 목표 레포트 한 장 (2026-12-24) — 인스타 4:5. 화면에 보이는 그림과 공유되는 그림이 같은 것이다.
export const REPORT_W = 1080
export const REPORT_H = 1350
const FONT = `"Pretendard Variable", Pretendard, -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", system-ui, sans-serif`
const font = (weight: number, px: number) => `${weight} ${px}px ${FONT}`

function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const q = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + q, y)
  ctx.arcTo(x + w, y, x + w, y + h, q)
  ctx.arcTo(x + w, y + h, x, y + h, q)
  ctx.arcTo(x, y + h, x, y, q)
  ctx.arcTo(x, y, x + w, y, q)
  ctx.closePath()
  ctx.fill()
}

/** 칸보다 긴 글은 줄여서 */
function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text
  let t = text
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1)
  return `${t}…`
}

export function drawYearReport(canvas: HTMLCanvasElement, g: YearGoal, hideMoney: boolean): void {
  canvas.width = REPORT_W
  canvas.height = REPORT_H
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const pct = savingPct(g.income, g.saving)
  const next = goalPct(g)
  const mid = REPORT_W / 2
  const p = palette()
  const text = (s: string, x: number, y: number, f: string, color: string, align: CanvasTextAlign = 'left') => {
    ctx.font = f
    ctx.fillStyle = color
    ctx.textAlign = align
    ctx.fillText(s, x, y)
  }

  // 배경은 흰색, 앱 색은 고리·막대·목표 띠에만 (2026-12-24 결영)
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, REPORT_W, REPORT_H)

  text(`${g.year - 1} 우리집 저축 레포트`, mid, 108, font(700, 36), p.text, 'center')
  text(reportTitle(pct), mid, 186, font(800, 66), p.onBrand, 'center')

  // 저축률 고리
  const cy = 440
  const r = 178
  ctx.lineWidth = 46
  ctx.lineCap = 'round'
  ctx.strokeStyle = `${p.fill}59`
  ctx.beginPath()
  ctx.arc(mid, cy, r, 0, Math.PI * 2)
  ctx.stroke()
  if (pct > 0) {
    ctx.strokeStyle = p.strong
    ctx.beginPath()
    ctx.arc(mid, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, pct / 100))
    ctx.stroke()
  }
  text('저축률', mid, cy - 62, font(700, 34), p.text, 'center')
  text(`${pct}%`, mid, cy + 54, font(800, pct >= 100 ? 96 : 116), p.onBrand, 'center')
  text(
    hideMoney ? '번 돈에서 저축하고 투자한 비율' : `한 달 평균 ${abbreviateKRW(g.saving)}씩 모았어요`,
    mid, 712, font(700, 36), p.onBrand, 'center',
  )

  // 옅은 회색 판 — 월별 지출과 많이 쓴 곳
  ctx.fillStyle = '#F5F6F8'
  box(ctx, 60, 762, REPORT_W - 120, 346, 44)
  text('월별 지출', 110, 828, font(800, 32), '#191F28')
  const max = Math.max(1, ...g.months.map((m) => m.total))
  const slot = 430 / Math.max(1, g.months.length)
  g.months.forEach((m, i) => {
    const h = Math.max(6, (Math.max(0, m.total) / max) * 160)
    const w = Math.min(28, slot * 0.66)
    const x = 110 + slot * i + (slot - w) / 2
    ctx.fillStyle = m.total === max ? p.strong : `${p.fill}99`
    box(ctx, x, 1030 - h, w, h, 8)
    text(String(Number(m.ym.slice(5))), x + w / 2, 1064, font(600, 21), '#4E5968', 'center')
  })

  text('많이 쓴 곳', 610, 828, font(800, 32), '#191F28')
  const all = g.cats.reduce((s, c) => s + c.average, 0) || 1
  g.cats.slice(0, 3).forEach((c, i) => {
    const y = 888 + i * 74
    const value = hideMoney ? `${Math.round((c.average / all) * 100)}%` : abbreviateKRW(c.average)
    text(value, 970, y, font(800, 28), '#191F28', 'right')
    const used = ctx.measureText(value).width
    ctx.font = font(700, 28)
    text(fit(ctx, c.category, 340 - used), 610, y, font(700, 28), '#4E5968')
    ctx.fillStyle = '#E5E8EB'
    box(ctx, 610, y + 14, 360, 14, 7)
    ctx.fillStyle = p.strong
    box(ctx, 610, y + 14, Math.max(14, 360 * (c.average / g.cats[0].average)), 14, 7)
  })

  // 새해 목표
  const more = cutTotal(g.cuts)
  ctx.fillStyle = p.fill
  box(ctx, 60, 1136, REPORT_W - 120, 116, 36)
  text(`${g.year}년 목표`, 110, 1207, font(800, 36), p.onBrand)
  text(
    more > 0
      ? hideMoney
        ? next > pct
          ? `저축률 ${pct}% → ${next}%`
          : `${g.cuts.filter((c) => c.to < c.from).length}가지 지출 줄이기`
        : `1년에 ${abbreviateKRW(more * 12)} 더`
      : `저축률 ${pct}% 지키기`,
    970, 1209, font(800, 42), p.onBrand, 'right',
  )
  text('모아불리  moabuli.com', mid, 1308, font(700, 28), p.text, 'center')
}

export async function shareYearReport(g: YearGoal, hideMoney: boolean) {
  await document.fonts?.ready
  const canvas = document.createElement('canvas')
  drawYearReport(canvas, g, hideMoney)
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'))
  if (!blob) return 'failed' as const
  return shareFile(
    new File([blob], `모아불리-${g.year - 1}-저축레포트.png`, { type: 'image/png' }),
    `${g.year - 1} 우리집 저축 레포트`,
  )
}
