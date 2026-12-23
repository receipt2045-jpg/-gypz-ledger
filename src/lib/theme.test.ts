import { beforeEach, describe, expect, it } from 'vitest'
import { applyTheme, PALETTES, readTheme, saveTheme } from './theme'

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}

describe('앱 색', () => {
  beforeEach(() => localStorage.clear())
  it('기본은 파랑, 고르면 남고 바로 바뀐다', () => {
    expect(readTheme()).toBe('blue')
    applyTheme()
    const blue = document.documentElement.style.getPropertyValue('--brand-fill')
    saveTheme('pink')
    expect(readTheme()).toBe('pink')
    expect(document.documentElement.style.getPropertyValue('--brand-fill')).not.toBe(blue)
  })
  it('네 가지 색이 모두 저장되고, 모르는 값은 파랑', () => {
    for (const t of Object.keys(PALETTES) as (keyof typeof PALETTES)[]) {
      saveTheme(t)
      expect(readTheme()).toBe(t)
    }
    localStorage.setItem('moabuli.theme', 'toString')
    expect(readTheme()).toBe('blue')
  })
  it('파스텔이어도 글씨가 읽힌다 (대비 4.5 이상)', () => {
    for (const p of Object.values(PALETTES)) {
      expect(contrast(p.text, '#FFFFFF')).toBeGreaterThan(4.5)
      expect(contrast(p.text, '#F2F4F6')).toBeGreaterThan(4.5)
      expect(contrast(p.text, p.soft)).toBeGreaterThan(4.5)
      expect(contrast(p.onBrand, p.fill)).toBeGreaterThan(4.5)
      expect(contrast(p.onBrand, p.strong)).toBeGreaterThan(4.5)
      expect(contrast(p.danger, '#FFFFFF')).toBeGreaterThan(4.3)
    }
  })
})
