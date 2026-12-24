// ── 앱 색 (2026-12-24) — 기본 파스텔 파랑, 설정에서 분홍·노랑·보라 ──
// 색은 여기서만 정한다. tailwind의 brand·danger가 이 변수를 읽는다(tailwind.config.js).
// 고른 색은 이 기기에만 남는다 — 부부가 서로 다른 색을 써도 된다.
import type { AssetGroup } from '../types'

export type Theme = 'blue' | 'pink' | 'yellow' | 'purple'

interface Palette {
  /** 버튼·막대 바탕. 연해서 위 글씨는 onBrand(먹색)로 쓴다 */
  fill: string
  /** 누른 버튼·테두리·강조 막대 */
  strong: string
  /** 흰 바탕 위 글씨 — 읽히게 진하다 */
  text: string
  /** brand/10처럼 옅게 까는 색의 원색 */
  tint: string
  /** 큰 면(공유 이미지) 바탕 */
  soft: string
  onBrand: string
  /** 예산 초과·지우기. 분홍에서는 헷갈리지 않게 주황빛 빨강 */
  danger: string
  /** 화면 바탕 — 앱 색을 아주 살짝 물들인다 (회색 바탕에 노랑이 붕 떠 보였다) */
  bg: string
  /** 화면 바깥·폰 맨 위 */
  frame: string
  /** 자산 종류 막대 — 같은 색의 진하기로만 나눈다 */
  assets: Record<AssetGroup, string>
}

export const PALETTES: Record<Theme, Palette> = {
  blue: {
    fill: '#ACCDF6', strong: '#8AB6EE', text: '#37659C', tint: '#6CA6EA', soft: '#E6F0FD',
    onBrand: '#1F2A37', danger: '#D93A48',
    bg: '#F1F4F9', frame: '#E3E9F1',
    assets: { realestate: '#8AB6EE', stock: '#4F7FC4', cash: '#C9DFF9', pension: '#37659C', consumable: '#C3C9D1' },
  },
  pink: {
    fill: '#F6BFD2', strong: '#EDA3BD', text: '#7D4759', tint: '#EC93B2', soft: '#FCEBF1',
    onBrand: '#33302F', danger: '#C8371B',
    bg: '#FAF5F7', frame: '#F1E8EB',
    assets: { realestate: '#EDA3BD', stock: '#C4718F', cash: '#F8D3DF', pension: '#8E5267', consumable: '#CFC8CA' },
  },
  yellow: {
    fill: '#FBE293', strong: '#EFCB62', text: '#785A10', tint: '#EDC040', soft: '#FFF8E0',
    onBrand: '#33302F', danger: '#D93A48',
    bg: '#FAF7EF', frame: '#F0EBDD',
    assets: { realestate: '#EFCB62', stock: '#C9962B', cash: '#F8E6AE', pension: '#8F6B1C', consumable: '#CFCBC2' },
  },
  purple: {
    fill: '#D3C8F5', strong: '#B7A6EA', text: '#5F4B9B', tint: '#A48EF0', soft: '#F2EEFD',
    onBrand: '#2B2640', danger: '#D93A48',
    bg: '#F6F4FA', frame: '#EAE6F2',
    assets: { realestate: '#B7A6EA', stock: '#7F69C8', cash: '#DDD4F8', pension: '#5F4B9B', consumable: '#CAC7D2' },
  },
}

const KEY = 'moabuli.theme'

export function readTheme(): Theme {
  try {
    const saved = localStorage.getItem(KEY)
    return (Object.keys(PALETTES) as Theme[]).find((t) => t === saved) ?? 'blue'
  } catch {
    return 'blue'
  }
}

/** 캔버스 그림처럼 CSS 변수를 못 쓰는 곳에서 */
export const palette = (): Palette => PALETTES[readTheme()]

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(' ')

export function applyTheme(theme: Theme = readTheme()) {
  const p = PALETTES[theme]
  const s = document.documentElement.style
  s.setProperty('--brand-fill', rgb(p.fill))
  s.setProperty('--brand-strong', rgb(p.strong))
  s.setProperty('--brand-text', rgb(p.text))
  s.setProperty('--brand-tint', rgb(p.tint))
  s.setProperty('--on-brand', rgb(p.onBrand))
  s.setProperty('--danger', rgb(p.danger))
  s.setProperty('--bg', rgb(p.bg))
  s.setProperty('--frame', rgb(p.frame))
  for (const [group, color] of Object.entries(p.assets)) s.setProperty(`--asset-${group}`, color)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', p.bg)
}

export function saveTheme(theme: Theme) {
  try {
    localStorage.setItem(KEY, theme)
  } catch {
    /* 저장이 막힌 브라우저 — 지금 화면에서만 바뀐다 */
  }
  // 색 전환 효과가 켜진 버튼은 노랑→보라에서 옛 색에 멈췄다 — 바꾸는 순간만 효과를 끈다
  const off = document.createElement('style')
  off.textContent = '*,*::before,*::after{transition:none!important}'
  document.head.appendChild(off)
  applyTheme(theme)
  void getComputedStyle(document.body).color
  requestAnimationFrame(() => requestAnimationFrame(() => off.remove()))
}
