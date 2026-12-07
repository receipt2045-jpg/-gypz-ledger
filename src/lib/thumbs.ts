// ── 사진 썸네일 (2026-12-08 결영: 유튜브 썸네일처럼 "뒤쪽에 사진 + 부크크체 제목 가운데") ──
// public/thumbs/<slug>.jpg — scripts/columns/og-cards.cjs가 사진 위에 제목을 얹어 만든다(가로 3:2).
// 칼럼은 전부, 자료는 scripts/columns/thumb-photos.json의 shares에 적은 것만. 없는 자료는 지금 표지 그대로.
// 그림을 다시 뽑으면 V를 올려야 폰에 남은 옛 그림이 바뀐다.
const V = 1

/** thumb-photos.json의 shares와 같은 목록 */
const SHARE_THUMBS = new Set([
  'auto',
  'meals',
  'moraxella',
  'toothpaste',
  'values',
  'survey',
  'cofix',
  'coupang',
  'child-benefit',
  'gift-guide',
  'gold',
  'home-loan',
  'home-cost',
  'leave',
])

export function thumbOf(slug: string): string | null {
  return slug.startsWith('column-') || SHARE_THUMBS.has(slug) ? `/thumbs/${slug}.jpg?v=${V}` : null
}
