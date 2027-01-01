import type { AssetGroup, CategoryGroup, Categories } from '../types'

export const GROUP_LABEL: Record<CategoryGroup, string> = {
  income: '수입',
  saving: '저축',
  investment: '투자',
  fixed: '고정지출',
  variable: '변동지출',
}

/** '기타'는 묶음마다 있어서 고르는 목록에선 어느 기타인지 붙여 보여 준다 (2027-01-01 초보자 검수) */
const ETC_OF: Record<CategoryGroup, string> = {
  income: '들어온 돈',
  saving: '저축',
  investment: '투자',
  fixed: '고정지출',
  variable: '변동지출',
}
export const catOptionLabel = (group: CategoryGroup, category: string) =>
  category === '기타' ? `기타 (${ETC_OF[group]})` : category

export const GROUP_ORDER: CategoryGroup[] = ['income', 'saving', 'investment', 'fixed', 'variable']

// 수입은 파랑(양수), 지출 그룹은 빨강 계열 액센트
export const GROUP_ACCENT: Record<CategoryGroup, string> = {
  income: 'text-brand',
  saving: 'text-brand',
  investment: 'text-brand',
  fixed: 'text-ink',
  variable: 'text-ink',
}

// 이름은 쉬운 말로(2026-10-05). 저장된 값(cash·stock…)은 그대로라 이미 넣은 자산은 다시 넣을 필요 없다.
// '집' = 전월세 보증금 + 내 집. 통계청은 보증금을 금융자산으로 세지만, 부부가 보기엔 '집에 들어간 돈'이다.
export const ASSET_GROUP_LABEL: Record<AssetGroup, string> = {
  cash: '예적금',
  stock: '투자',
  realestate: '집',
  pension: '연금',
  consumable: '기타',
}

export const ASSET_GROUP_ORDER: AssetGroup[] = [
  'cash',
  'stock',
  'realestate',
  'pension',
  'consumable',
]

/** 아이 앞으로 들어오는 돈의 기본 수입 항목 (2026-10-27) */
export const SUPPORT_INCOME = '아동수당·지원금'
export const GIFT_INCOME = '용돈·선물'
export const CHILD_INCOME = [SUPPORT_INCOME, GIFT_INCOME]

/** 아이를 등록 안 한 집엔 아동수당·용돈 수입 항목을 안 보인다 — 저장된 항목은 그대로 둔다 (2026-10-27) */
export function visibleCategories(categories: Categories, childNames?: string[]): Categories {
  if (childNames && childNames.length > 0) return categories
  return { ...categories, income: categories.income.filter((c) => !CHILD_INCOME.includes(c)) }
}

export const DEFAULT_CATEGORIES: Categories = {
  // 아동수당·지원금, 용돈·선물 (2026-10-27) — 월급과 섞지 않는다. 아이 이름으로 받을 수도 있다
  income: ['주수입', '부수입', '투자수익', '아동수당·지원금', '용돈·선물', '기타'],
  saving: ['주택청약', '예금', '적금', '연금', '목적저금', '기타'],
  investment: ['주식', '부동산', '코인', '기타'],
  fixed: ['보험', '통신', '용돈', '주거', '구독', '기타'],
  variable: [
    '식비',
    '외식',
    '배달',
    '카페',
    '교통',
    '생활용품',
    '건강',
    '육아',
    '꾸밈',
    '자기계발',
    '여행',
    '자동차',
    '문화생활',
    '세금',
    '반려견',
    '경조사',
    '기타',
  ],
}

/**
 * 같은 이름이 다른 그룹에 이미 있는지 찾는다 (없으면 null).
 *
 * 이름이 두 그룹에 걸치면 항목이 스텝마다 따로 생겨서,
 * 한쪽에서 지워도 다른 스텝에 남아 "안 지워진다"로 보인다.
 * (실제 제보: '부수입'이 고정지출·변동지출 양쪽에 등록된 사례)
 * '기타'처럼 처음부터 모든 그룹에 있는 기본 이름은 예외로 둔다.
 */
export function findCategoryGroup(
  categories: Categories,
  name: string,
  exceptGroup: CategoryGroup,
): CategoryGroup | null {
  const trimmed = name.trim()
  if (!trimmed || SHARED_CATEGORIES.includes(trimmed)) return null
  for (const g of GROUP_ORDER) {
    if (g === exceptGroup) continue
    if (categories[g].includes(trimmed)) return g
  }
  return null
}

/** 여러 그룹에 함께 두어도 되는 기본 이름 */
export const SHARED_CATEGORIES = ['기타']

/**
 * 무지출 기록용 카테고리.
 * 안 쓴 날도 기록으로 남겨야 연속(스트릭)이 끊기지 않는다.
 * 금액 0원으로 저장되며, 예산·정산 합계에는 잡히지 않는다.
 */
export const NO_SPEND = '무지출'

// 용어 툴팁 문구 (개선브리프 5장 최종본 그대로)
export const TERM_TIP = {
  netWorth: '자산에서 부채를 뺀 금액이에요',
  surplus: '수입에서 저축·투자·지출을 빼고 남은 돈이에요',
  savingRate: '번 돈 중 저축·투자로 간 비율입니다',
  purposeSaving: '여행·비상금처럼 목적을 정해 모으는 돈이에요',
  cash: '통장·예금·적금·청약처럼 모아 둔 돈이에요',
} as const

// 비정기 지출 — 매달은 아니지만 반드시 오는 돈 (공동 카드·계좌 지출이 주로 여기 담긴다)
// 예산이 무너지는 1위 원인이 비정기 지출이라, 경조사만이 아니라 폭넓게 담는다.
export const OCCASION_CATEGORIES = [
  '가족경조사',
  '지인경조사',
  '명절',
  '자동차',
  '세금·보험',
  '병원',
  '여행',
  '가전·가구',
  '기타',
]
