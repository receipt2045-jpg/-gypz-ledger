// ── 결영이네 자료 나눔 (2026-10-24) ──
// 단톡·인스타로 나눈 자료를 한곳에 모은다. 새 자료 = 페이지 하나 + 여기 한 줄.
// 이 목록 하나로 공개 목록(/share), 돈 공부 탭, 각 자료 맨 끝 '다른 자료'가 같이 바뀐다.

// 2026-11-21 자료가 늘어 '짠테크'를 나눴다 — 쿠팡 돌려받기·AI 설문처럼 아끼고 버는 자료
// 2026-11-26 집밥 플래너(/recipes)로 '집밥'을 더했다 — 2026-12-06 플래너는 식단 달력(/meals)으로 합쳐 목록에서 뺐다
export type ShareCategory = '내집마련' | '육아' | '짠테크' | '재테크' | '집밥'

export interface ShareItem {
  slug: string
  /** 앱 주소 (#/ 뒤) */
  path: string
  title: string
  sub: string
  category: ShareCategory
  /** 'YYYY-MM-DD' — 최신순 정렬·NEW 표시 */
  date: string
  /** 읽는 데 걸리는 시간(분) */
  minutes: number
  /** 썸네일 대신 쓰는 그림 글자와 바탕색 — 그림 파일이 생기면 바꾼다 */
  emoji: string
  tint: string
  /** 머니그랩(남편) 자료 — 지금은 목록에서 숨긴다 (HIDE_MONEYGRAB) */
  by?: '머니그랩'
  /** 실제 표지 사진 주소 — 있으면 귀여운 그림 대신 (카페 칼럼 첫 사진, 2026-12-01) */
  cover?: string
  /** 글자 표지 — 줄마다 크게 (카페 칼럼 표지의 큰 글씨, 2026-12-01) */
  coverText?: string[]
}

/**
 * 머니그랩 자료 숨김 (2026-11-30 결영: "머니그랩 관련된 거는 일단 숨김 처리").
 * 자료 나눔 목록·돈 공부 탭·글 끝 '다른 자료'에서만 뺀다. 주소(moabuli.com/cofix)는 그대로 열린다 —
 * 인스타 댓글 DM으로 이미 나간 링크가 깨지지 않게. 다시 보이게 하려면 false로.
 */
export const HIDE_MONEYGRAB = true

import { COLUMN_SHARES } from './columns'

export const SHARE_CATEGORIES: ShareCategory[] = ['내집마련', '육아', '짠테크', '재테크', '집밥']

/** 주소의 ?c= 값 → 분류 (모르는 값이면 전체) */
export const parseShareCategory = (v: string | null): ShareCategory | null =>
  SHARE_CATEGORIES.find((c) => c === v) ?? null

export const SHARES: ShareItem[] = [
  {
    slug: 'japan-bag',
    path: '/japan-bag',
    title: '일본에서 사면 진짜 얼마나 쌀까?',
    sub: '한국 가격과 일본 가격을 넣으면 환급과 입국 세금까지 계산해 아끼는 돈이 나와요',
    category: '짠테크',
    date: '2027-01-01',
    minutes: 2,
    emoji: '👜',
    tint: 'bg-amber-50',
  },
  {
    slug: 'happy-house',
    path: '/happy-house',
    title: 'SH 행복주택, 우리 집 소득으로 될까?',
    sub: '한 달 소득을 넣으면 2026년 3차 모집 소득 기준에 드는지 바로 나와요',
    category: '내집마련',
    date: '2027-01-01',
    minutes: 2,
    emoji: '🔑',
    tint: 'bg-sky-50',
  },
  {
    slug: 'jeonse',
    path: '/jeonse',
    title: '전세 vs 월세, 우리 집은 뭐가 나을까?',
    sub: '숫자 네 개만 넣으면 월세가 얼마보다 싸야 이득인지 바로 나와요',
    category: '내집마련',
    date: '2026-12-28',
    minutes: 2,
    emoji: '🏠',
    tint: 'bg-sky-50',
  },
  {
    slug: 'year-review',
    path: '/year-review',
    title: '부부 연말회고, 2027년 계획까지 한 번에',
    sub: '각자 폰에서 질문 4개, 같이 2개만 적으면 우리 부부 결산을 그림 한 장으로 저장할 수 있어요',
    category: '재테크',
    date: '2026-12-27',
    minutes: 10,
    emoji: '📝',
    tint: 'bg-blue-50',
  },
  {
    slug: 'auto',
    path: '/auto',
    title: '애 보면서 만든 콘텐츠 자동화 구조',
    sub: '새벽에 한 줄 보내고 자면 아침에 릴스 초안이 와 있어요 — 결영이네 하루와 AI 자동화반 신청서',
    category: '짠테크',
    date: '2026-11-30',
    minutes: 3,
    emoji: '🤖',
    tint: 'bg-sky-50',
  },
  {
    slug: 'meals',
    path: '/meals',
    title: '12월 한 달 제철 집밥 식단 달력',
    sub: '11/30~12/27 직접 조리 32끼 — 날짜별 식단·레시피와 월·목 장보기 8회차 리스트',
    category: '집밥',
    date: '2026-11-30',
    minutes: 5,
    emoji: '🗓️',
    tint: 'bg-orange-50',
  },
  {
    slug: 'moraxella',
    path: '/moraxella',
    title: '수건 쉰내 잡는 모락셀라균 세제 6종 비교',
    sub: '캡슐은 개당, 액체는 100ml당으로 나누고 향료·보존제까지 봤어요 — 아기 있는 집 체크리스트 5',
    category: '짠테크',
    date: '2026-11-27',
    minutes: 3,
    emoji: '🧺',
    tint: 'bg-emerald-50',
  },
  {
    slug: 'toothpaste',
    path: '/toothpaste',
    title: '무불소 아기치약 10종, 성분·뚜껑·가격 비교',
    sub: '어린이집에 보낼 치약 10종을 10g당 가격으로 비교하고, 양치 파우치 3종까지 정리했어요',
    category: '육아',
    date: '2026-11-21',
    minutes: 5,
    emoji: '🪥',
    tint: 'bg-cyan-50',
  },
  {
    slug: 'values',
    path: '/values',
    title: '부부 재테크 가치관 체크리스트 50',
    sub: '아내·남편이 각자 1~5점 매기면 궁합 점수와 생각이 먼 것을 보여 줘요 — 폰이 따로면 링크로 합쳐서',
    category: '재테크',
    date: '2026-11-19',
    minutes: 10,
    emoji: '💑',
    tint: 'bg-pink-50',
  },
  {
    slug: 'survey',
    path: '/survey',
    title: '커피값, AI 비서가 벌어와요',
    sub: '기프티콘 주는 설문을 하루 2번 AI가 찾아서 대신 응모해요 — 명령어 복사해서 그대로 쓰기',
    category: '짠테크',
    date: '2026-11-19',
    minutes: 3,
    emoji: '☕',
    tint: 'bg-amber-50',
  },
  {
    slug: 'cofix',
    path: '/cofix',
    by: '머니그랩',
    title: '코픽스 오르면, 우리집 이자는 얼마 더?',
    sub: '남은 대출금·금리만 넣으면 다음 금리변경일부터 한 달에 더 내는 돈을 계산해요',
    category: '내집마련',
    date: '2026-11-17',
    minutes: 2,
    emoji: '📈',
    tint: 'bg-blue-50',
  },
  {
    slug: 'coupang',
    path: '/coupang',
    title: '쿠팡에서 쓴 돈, 돌려받는 3가지',
    sub: '최저가 알림 → 기프티콘 → 결제금액 2% 현금까지, 순서대로 정리했어요',
    category: '짠테크',
    date: '2026-11-09',
    minutes: 3,
    emoji: '🛒',
    tint: 'bg-red-50',
  },
  {
    slug: 'child-benefit',
    path: '/child-benefit',
    title: '부모급여·아동수당, 앞으로 몇 달 더 받을까',
    sub: '아이 생일만 넣으면 2026년 바뀐 금액으로 남은 달과 합계를 계산해요',
    category: '육아',
    date: '2026-10-27',
    minutes: 2,
    emoji: '👶',
    tint: 'bg-violet-50',
  },
  {
    slug: 'gift-guide',
    path: '/gift-guide',
    title: '아이 통장에 넣은 돈, 증여 신고 해야 할까?',
    sub: '한 번에·나눠서·정기금·기한 지나서까지, 홈택스 신고 순서도 정리했어요',
    category: '육아',
    date: '2026-10-27',
    minutes: 5,
    emoji: '🐷',
    tint: 'bg-orange-50',
  },
  {
    slug: 'gold',
    path: '/gold',
    title: '금 처음 산다면, 수수료부터 보세요',
    sub: '같은 100만 원어치인데 떼이는 돈이 4천 원일 수도, 14만 원일 수도 있어요',
    category: '재테크',
    date: '2026-10-24',
    minutes: 4,
    emoji: '🪙',
    tint: 'bg-amber-50',
  },
  {
    slug: 'home-loan',
    path: '/calc/home-loan',
    title: '우리 조건에 맞는 내집마련 대출 찾기',
    sub: '신생아 특례·디딤돌·보금자리까지 한 번에 비교해요',
    category: '내집마련',
    date: '2026-10-20',
    minutes: 3,
    emoji: '🔑',
    tint: 'bg-emerald-50',
  },
  {
    slug: 'home-cost',
    path: '/calc/home-cost',
    title: '집 살 때, 집값 말고 잔금날 더 드는 돈',
    sub: '취득세·중개수수료·이사비까지 미리 계산해요',
    category: '내집마련',
    date: '2026-10-07',
    minutes: 2,
    emoji: '🏠',
    tint: 'bg-sky-50',
  },
  {
    slug: 'leave',
    path: '/leave',
    title: '육아휴직하면 매달 얼마 남을까',
    sub: '우리집 숫자로 휴직 기간 한 달 살림을 미리 계산해요',
    category: '육아',
    date: '2026-09-29',
    minutes: 3,
    emoji: '🍼',
    tint: 'bg-pink-50',
  },
  // 카페 칼럼(src/lib/columns.json, 2026-12-01) — 결영 "카페 자료는 보이게 해줘"
  ...COLUMN_SHARES,
]

/** 숨긴 자료까지 전부, 최신순 — 주소로 자료 찾기(글 맨 위 분류·표지)에 쓴다 */
export const allSharesByDate = (): ShareItem[] =>
  [...SHARES].sort((a, b) => (a.date < b.date ? 1 : -1))

/** 목록에 보이는 자료, 최신순 */
export const sharesByDate = (): ShareItem[] =>
  allSharesByDate().filter((s) => !(HIDE_MONEYGRAB && s.by === '머니그랩'))

/** 올린 지 2주 안이면 NEW */
export function isNewShare(item: ShareItem, now: Date = new Date()): boolean {
  const days = (now.getTime() - new Date(`${item.date}T00:00:00`).getTime()) / 86_400_000
  return days < 14
}

/** "10월 24일" */
export const shareDate = (d: string) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`

const WEEK = '일월화수목금토'
/** "11월 30일 (월)" — 어피티처럼 요일까지 */
export const shareDay = (d: string) =>
  `${shareDate(d)} (${WEEK[new Date(`${d}T00:00:00`).getDay()]})`

/** "2026년 11월 27일 (금)" — 글 맨 위 */
export const shareFullDay = (d: string) => `${d.slice(0, 4)}년 ${shareDay(d)}`

// ── 자료 종류 (2026-11-30 어피티식 자료 나눔) ──
// 주제(분류)와 따로, 첫 화면 칸을 자료 모양으로 나눈다. 새 자료는 따로 적지 않아도 아래 규칙으로 들어간다.
// 2026-12-01 카페 칼럼을 옮기며 '칼럼'을 더했다. 2026-12-21 머니툰은 모든 버전에서 뺐다
export type ShareFormat = '계산기' | '비교·정리' | '칼럼' | '집밥'
export const SHARE_FORMATS: ShareFormat[] = ['계산기', '비교·정리', '칼럼', '집밥']

/** 우리집 숫자를 넣으면 답이 나오는 자료 — 새 계산기를 올리면 여기 한 줄 */
const CALC_SLUGS = new Set(['happy-house', 'japan-bag', 'jeonse', 'cofix', 'child-benefit', 'home-loan', 'home-cost', 'leave', 'values', 'year-review'])

export function shareFormat(item: ShareItem): ShareFormat {
  if (item.path.startsWith('/column/')) return '칼럼'
  if (item.category === '집밥') return '집밥'
  if (CALC_SLUGS.has(item.slug)) return '계산기'
  return '비교·정리'
}

/** 주소의 ?t= 값 → 종류 (모르는 값이면 첫 화면) */
export const parseShareFormat = (v: string | null): ShareFormat | null =>
  SHARE_FORMATS.find((f) => f === v) ?? null

/** 지금 보는 자료 말고 다른 자료 — 같은 분류 먼저, 그다음 최신순 */
export function otherShares(path: string, count = 4): ShareItem[] {
  // moabuli.com/gold 링크는 Cloudflare가 /gold/로 돌려보내서 #/gold/로 열린다 — 끝 /는 떼고 비교
  const currentPath = path.length > 1 ? path.replace(/\/+$/, '') : path
  // 레시피 한 가지(/recipes/kimchi-jjigae)도 '집밥 레시피' 자료 안이다
  const inside = (s: ShareItem) => currentPath === s.path || currentPath.startsWith(`${s.path}/`)
  const current = SHARES.find(inside)
  return sharesByDate()
    .filter((s) => !inside(s))
    .sort((a, b) => {
      const sa = current && a.category === current.category ? 0 : 1
      const sb = current && b.category === current.category ? 0 : 1
      return sa - sb
    })
    .slice(0, count)
}
