// ── 결영이네 칼럼 (2026-12-01) ──
// 네이버 카페 「결영 X 머니그랩 게시판」(부자 마인드·절약·부수입·주식·부동산)에 써 온 글을 옮겼다.
// 결영: "카페 자료는 보이게 해줘" — 머니그랩 글이어도 by를 붙이지 않는다(목록에 보인다).
//
// 목록(제목·설명·날짜·표지)만 앱에 넣고, 본문은 public/columns/<카페 글 번호>.json을 글을 열 때 읽는다
// — 54편 본문을 앱에 다 넣으면 첫 화면이 무거워진다.
// 모양은 카페 스마트에디터 글에서 한 틀로 맞췄다: 번호 소제목 · 문단(굵게) · 강조 문장 · 설명 상자 ·
// 표 · 사진 · 흐름(↓) · 목록 · '정리하면' 상자. 인사말·렛츠고·해시태그는 뺐다.
import type { ShareCategory, ShareItem } from './shares'
import INDEX from './columns.json'

export const CAFE_URL = 'https://cafe.naver.com/selfweddingprep'
export const cafeArticleUrl = (id: number) => `${CAFE_URL}/${id}`

export interface ColumnMeta {
  /** 카페 글 번호 — 주소 moabuli.com/column/<id> */
  id: number
  title: string
  sub: string
  date: string
  /** 카페 게시판 (부동산·주식·부자 마인드 …) */
  board: string
  category: ShareCategory
  writer: '머니그랩' | '결영이네'
  minutes: number
  /** 카페 글 첫 사진 (네이버 사진 — referrerPolicy no-referrer로만 열린다) */
  cover?: string
}

/** 문단 조각 — 짝수 칸 보통, 홀수 칸 굵게 */
export type Segs = string[]

export type ColumnBlock =
  | { t: 'h'; no?: number; text: string }
  | { t: 'p'; s: Segs; em?: boolean }
  | { t: 'list'; items: Segs[] }
  | { t: 'sum'; title: string; items: Segs[] }
  | { t: 'box'; lines: string[] }
  | { t: 'table'; rows: string[][] }
  | { t: 'img'; src: string; cap?: string }
  | { t: 'flow'; steps: string[] }
  | { t: 'link'; url: string; title: string }

export interface ColumnBody {
  id: number
  title: string
  /** 연재 이름 (예: 결영이네 부동산 뜯어보기 ⑪ · 재개발 빌라) */
  series?: string
  blocks: ColumnBlock[]
}

export const COLUMNS: ColumnMeta[] = INDEX as ColumnMeta[]

const EMOJI: Record<string, string> = {
  부동산: '🏠',
  주식: '📈',
  '부자 마인드': '💰',
  절약: '🐷',
  부수입: '💵',
}

export const COLUMN_SHARES: ShareItem[] = COLUMNS.map((c) => ({
  slug: `column-${c.id}`,
  path: `/column/${c.id}`,
  title: c.title,
  sub: c.sub,
  category: c.category,
  date: c.date,
  minutes: c.minutes,
  emoji: EMOJI[c.board] ?? '📰',
  tint: 'bg-blue-50',
  ...(c.cover ? { cover: c.cover } : {}),
}))

export const columnOf = (id: number) => COLUMNS.find((c) => c.id === id)

export async function fetchColumn(id: number): Promise<ColumnBody | null> {
  const res = await fetch(`/columns/${id}.json`)
  if (!res.ok) return null
  return (await res.json()) as ColumnBody
}
