// ── 결영이네 칼럼 (2026-12-01) ──
// 네이버 카페 「결영 X 머니그랩 게시판」(부자 마인드·절약·부수입·주식·부동산)에 써 온 글을 옮겼다.
// 결영: "카페 자료는 보이게 해줘" — 머니그랩 글이어도 by를 붙이지 않는다(목록에 보인다).
//
// 목록(제목·설명·날짜·표지)만 앱에 넣고, 본문은 public/columns/<카페 글 번호>.json을 글을 열 때 읽는다
// — 50편 넘는 본문을 앱에 다 넣으면 첫 화면이 무거워진다.
// 모양은 카페 스마트에디터 글에서 한 틀로 맞췄다: 번호 소제목 · 문단(굵게) · 강조 문장 · 설명 상자 ·
// 표 · 사진 · 흐름(↓) · 목록 · '정리하면' 상자. 인사말·렛츠고·해시태그는 뺐다.
import type { ShareCategory, ShareItem } from './shares'
import INDEX from './columns.json'
import { siteFile } from './site'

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
  /**
   * 어디서 온 글인지 — 없으면 카페에서 옮긴 글(id = 카페 글 번호).
   * 'moabuli' = 원고를 받아 모아불리에 바로 올린 글(2026-12-02~, id는 100001부터). 카페 원문 링크가 없다.
   * 올리는 법: scripts/columns/README.md
   */
  source?: 'moabuli'
  minutes: number
  /** 카페 글 첫 사진 (네이버 사진 — referrerPolicy no-referrer로만 열린다) */
  cover?: string
  /** 표지에 적힌 큰 글씨 — 줄마다 (표지가 없으면 제목의 본 제목을 두 줄로) */
  coverText: string[]
}

/** 문단 조각 — 짝수 칸 보통, 홀수 칸 굵게 */
export type Segs = string[]

/**
 * 빨간펜·형광펜 (2026-12-15 결영 "카페글처럼 볼드·하이라이트·빨간펜") — 글귀를 적어 두면
 * 화면에서 그 글귀가 나오는 자리만 칠한다. 본문 글자(s·items)는 그대로라 검색·요약에 섞이지 않는다.
 */
export interface Marks {
  red?: string[]
  hl?: string[]
}

export type ColumnBlock =
  | { t: 'h'; no?: number; text: string }
  | ({ t: 'p'; s: Segs; em?: boolean } & Marks)
  | ({ t: 'list'; items: Segs[] } & Marks)
  | ({ t: 'sum'; title: string; items: Segs[] } & Marks)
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
  /** 검색 결과에 나올 제목·설명 — 화면 제목(title)·카톡 카드는 원고 그대로 둔다 (2027-01-02) */
  seo?: { title: string; desc: string }
  /** 글 끝 '많이 묻는 질문' — 본문에 있는 내용만 */
  faq?: { q: string; a: string }[]
  /** 글 끝 '이어서 읽기' — 우리 사이트 주소(/column/100003/) */
  related?: { title: string; to: string }[]
}

export const COLUMNS: ColumnMeta[] = INDEX as ColumnMeta[]

const EMOJI: Record<string, string> = {
  부동산: '🏠',
  주식: '📈',
  '부자 마인드': '💰',
  절약: '🐷',
  부수입: '💵',
}

/**
 * 제목 주제로 그림 고르기 (2026-12-01 결영: "매 칼럼마다 내용이 달랐으면") — 앞에서부터 처음 맞는 것.
 * 그림 글자 → CuteArt(BY_EMOJI). 링크 미리보기 그림(public/og/column)도 같은 목록으로 만들었다.
 */
const TOPIC: [RegExp, string][] = [
  [/엔비디아|젠슨|AI/, '🤖'],
  [/환율|원화|달러/, '💵'],
  [/재건축|재개발|분담금|비례율|사옥|빌딩|오피스텔|은마|장위|철산|공급/, '🏢'],
  [/전세|월세|전월세|청약|신혼희망|빌라|입주/, '🔑'],
  [/대책|정책|세제|개편|허가|선거|지시|이전|규제|포퓰리즘|부채/, '📄'],
  [/금리|이자|대출|코픽스|주담대|FOMC|채권|국채|TGA|바이백|물가/, '🪙'],
  [/예금|저축|자산|증안펀드|ETF|애프터마켓|상장/, '🐷'],
]
export const columnEmoji = (c: Pick<ColumnMeta, 'title' | 'board'>) =>
  TOPIC.find(([re]) => re.test(c.title))?.[1] ?? EMOJI[c.board] ?? '📰'

export const columnShare = (c: ColumnMeta): ShareItem => ({
  slug: `column-${c.id}`,
  path: `/column/${c.id}`,
  title: c.title,
  sub: c.sub,
  category: c.category,
  date: c.date,
  minutes: c.minutes,
  emoji: columnEmoji(c),
  tint: 'bg-blue-50',
  // 카페 표지 사진은 분위기가 안 맞아서 큰 글씨만 (2026-12-01)
  coverText: c.coverText,
})

export const COLUMN_SHARES: ShareItem[] = COLUMNS.map(columnShare)

export const columnOf = (id: number) => COLUMNS.find((c) => c.id === id)

/** 이미 받은 본문 — 미리 그려 둔 글을 깜빡임 없이 이어받고(main.tsx), 다시 열 때 기다리지 않게 */
const bodies = new Map<number, ColumnBody>()
export const cachedColumn = (id: number) => bodies.get(id)
export const keepColumn = (body: ColumnBody) => void bodies.set(body.id, body)

export async function fetchColumn(id: number): Promise<ColumnBody | null> {
  // 앱에 담긴 화면이면 moabuli.com에서 받는다 — 앱을 낸 뒤에 올린 칼럼도 열리게 (2026-12-18)
  const res = await fetch(siteFile(`/columns/${id}.json`))
  if (!res.ok) return null
  const body = (await res.json()) as ColumnBody
  keepColumn(body)
  return body
}
