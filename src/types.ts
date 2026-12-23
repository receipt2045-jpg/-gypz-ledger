import type { LoanInfo } from './lib/loan'
import type { SavingPlan } from './lib/saving'
export type CategoryGroup = 'income' | 'saving' | 'investment' | 'fixed' | 'variable'
// 그룹 라벨: 수입, 저축, 투자, 고정지출, 변동지출

/**
 * 모을 돈 목표 — 자산 로드맵의 기준점.
 * 집·집값은 넣지 않는다. 금액과 시점만 사용자가 정하고, 나머지는 정산에서 계산한다.
 */
export interface SavingsGoal {
  amount: number // 목표 금액(원)
  targetYm: string // 'YYYY-MM'
  name?: string // 비워도 된다 ("1억", "아이 학자금"…)
  role1?: string // 이 목표에서 구성원 1이 맡는 것
  role2?: string
  reason?: string // 이 돈을 모으는 이유 — 홈에도 한 줄로 띄운다
  createdYm?: string // 세운 달
  /**
   * 세울 때 자산(원). '모을 돈'은 지금 자산 위에 새로 얹는 돈이라,
   * 진행은 (지금 자산 − 이 값)으로 센다. 목표를 고쳐도 이 값은 유지한다 —
   * 고칠 때마다 0%로 돌아가면 안 된다.
   */
  baseAssets?: number
}

export interface Profile {
  member1Name: string // 기본 "남편"
  member2Name: string // 기본 "아내"
  member1Color?: string // 아바타 색상 키 (없으면 blue) — lib/memberColors
  member2Color?: string // 아바타 색상 키 (없으면 pink)
  childNames?: string[] // 자녀 (자산 소유자로 사용, 예: "첫째", "자녀1")
  targetNetWorth: number // 10년 목표 순자산(원)
  startYear: number
  goal?: SavingsGoal // 없으면 로드맵이 '목표 넣기 전' 화면을 보여준다
  roadmap?: Roadmap // 자산 로드맵 페이지(/roadmap)의 가정·계획. 없으면 기본값으로 계산한다
  /** 우리집 한 달 시작일 1~28 (없으면 1). 15면 10월 = 10월 15일 ~ 11월 14일 — lib/format.ymOfDate */
  monthStartDay?: number
  /** 아이 생일 'YYYY-MM-DD' (아이 이름 → 생일). 부모급여·아동수당 금액이 바뀌는 달·끝나는 달을 맞춘다 */
  childBirths?: Record<string, string>
  /** 아이 앞으로 매달 들어오는 돈 (2026-10-27) — lib/childRecurring */
  childRecurring?: ChildRecurring[]
  /** 홈 '이번 달 변동지출'에 띄울 종류 (2026-12-21, 설정에서 고름). 없으면 예산 큰 5개, 빈 배열이면 숨김 */
  homeCats?: string[]
  /** 매달 나가는 돈·할부 (2026-12-22) — lib/monthlySpends. 저장은 changeMonthlySpends로만 (프로필 저장엔 안 실린다) */
  monthlySpends?: MonthlySpend[]
  /** 1년 돌아보고 세운 새해 목표 (2026-12-24, 연도 → 레포트) — lib/yearGoal */
  yearGoals?: Record<string, YearGoal>
}

export interface YearGoalCat {
  category: string
  kind: 'fixed' | 'variable'
  /** 한 달 평균(원) */
  average: number
}

export interface YearGoalCut {
  category: string
  from: number
  to: number
}

/** 새해 목표와 레포트 — 합계만 남긴다. 결제 한 건씩이나 가게 이름은 저장하지 않는다 */
export interface YearGoal {
  /** 목표를 세운 해 (돌아본 해 + 1) */
  year: number
  source: 'card' | 'record'
  months: { ym: string; total: number }[]
  cats: YearGoalCat[]
  /** 한 달 평균 수입·저축(투자 포함) */
  income: number
  saving: number
  cuts: YearGoalCut[]
}

/** 매달 나가는 돈 한 줄. 그날이 지나 앱을 열면 그달 소비 기록에 저절로 적는다 */
export interface MonthlySpend {
  id: string
  /** 기록 메모로 들어가는 이름 (예: 넷플릭스) */
  label: string
  kind: 'fixed' | 'variable'
  category: string
  /** 매달 같은 돈이면 한 달 금액, 할부면 전체 금액 */
  amount: number
  /** 할부 개월 수. 없으면 매달 같은 돈 */
  count?: number
  /** 나가는 날 1~31 (그 달에 없는 날이면 말일) */
  day: number
  /** 'YYYY-MM' 이 달부터 — 할부는 첫 결제 달 */
  startYm: string
  /** 이 달까지 적었다 'YYYY-MM' — 지운 기록이 되살아나지 않게 */
  doneYm?: string
  memberNo: 1 | 2
  shared?: boolean
  cardOwner?: 1 | 2
  cash?: boolean
}

/** 매달 들어오는 아이 돈. 25일이 지나 앱을 열면 그달 기록을 자동으로 적는다 */
export interface ChildRecurring {
  id: string
  child: string
  /** allowance 아동수당 / parentPay 부모급여 / other 다른 지원금 */
  kind: 'allowance' | 'parentPay' | 'other'
  /** 기록 메모로 들어가는 이름 (예: 아동수당) */
  label: string
  /** 매달 금액. 부모급여는 0~11개월 금액 */
  amount: number
  /** 부모급여 12~23개월 금액 (생일을 알 때만 씀) */
  amountAfter1?: number
  /** 들어오는 날 1~28 */
  day: number
  /** 'YYYY-MM' 이 달부터 */
  startYm: string
  /** 받지 않은 달 'YYYY-MM' */
  skip?: string[]
  /** 이 달까지 적었다 'YYYY-MM' — 지운 기록이 되살아나지 않게 */
  doneYm?: string
  /** 멈춘 달 — 이 달 다음부터 안 적는다 */
  stoppedYm?: string
  childKeep: boolean
  gift: boolean
}

/** 로드맵에 넣는 큰일. 종류마다 쓰는 칸이 다르다 — lib/roadmap.flowAt 참고 */
export type RoadmapEventKind = 'house' | 'child' | 'leave' | 'car' | 'job' | 'parents' | 'custom'

export interface RoadmapEvent {
  id: string
  kind: RoadmapEventKind
  ym: string // 시작 달 'YYYY-MM' (자녀는 태어난 달)
  title?: string // 직접 입력·자녀 이름
  once?: number // 한 번에 나가는 돈(원) — 차, 부모님 목돈, 직접 입력
  monthly?: number // 매달 덜 모이는 돈(원). 이직처럼 더 모이면 음수
  months?: number // 기간(개월). 없으면 계속 — 육아휴직·부모님 지원·직접 입력
  price?: number // 집값
  loan?: number // 대출
  member?: 1 | 2 // 육아휴직 쓰는 사람
}

/** 자산 로드맵 가정. 비워 둔 값은 가계부 기록으로 채운다 */
export interface Roadmap {
  targetYear?: number // 목표 연도 (없으면 startYear + 10)
  monthlySaving?: number // 한 달 저축 직접 입력 (없으면 최근 가계부 평균)
  income1?: number // 월소득 직접 입력 (없으면 최근 가계부 평균)
  income2?: number
  returnRate?: number // 연 수익률 (기본 0.05)
  incomeGrowth?: number // 연 소득 상승률 — 저축도 같이 는다고 본다 (기본 0.03)
  realTerms?: boolean // 물가 빼고 지금 돈 가치로 보기
  events: RoadmapEvent[]
}

export interface BudgetItem {
  id: string
  group: CategoryGroup
  category: string // 예: 주수입, 식비, 예금...
  member: 1 | 2 // 구성원
  planned: number // 예산
  actual: number // 결산(실제)
  note?: string
  /**
   * 공동통장에서 나가는 돈 (2026-10-07, 예산 표의 '공동' 칸).
   * member는 그대로 둔다 — 정산은 사람별이라 누군가의 몫으로는 잡혀야 한다.
   */
  shared?: boolean
}

export interface MonthlyLedger {
  ym: string // "2026-07"
  items: BudgetItem[]
  closed: boolean // 결산 완료 여부 (두 구성원 모두 정산하면 true)
  settledMembers?: (1 | 2)[] // 정산을 마친 구성원
  /** 각자 공동통장으로 보내는 돈(원). 없으면 공동통장을 안 쓰는 달 — lib/budgetPlan */
  contributions?: Contributions
}

export interface Contributions {
  1: number
  2: number
}

export type AssetGroup = 'cash' | 'stock' | 'realestate' | 'pension' | 'consumable'
// 라벨: 예적금, 투자, 집(전월세 보증금·내 집), 연금, 기타(자동차 등) — constants.ASSET_GROUP_LABEL

export interface AssetItem {
  id: string
  kind: 'asset' | 'debt'
  group: AssetGroup
  name: string // 예: 토스 비상금, 신한 청약
  amount: number // 원화 환산액(원). 외화 항목은 마지막 계산 시점 값(폴백용)
  currency?: string // 통화 코드 (없으면 KRW). USD/EUR/JPY = 외화
  fxAmount?: number // 외화 원금 (currency가 외화일 때). 원화 환산은 실시간 환율로 계산
  owner?: string // 남편/아내/공동
  note?: string
  /** 부채만 — 대출 정보가 있으면 매달 갚는 돈을 계산하고 갚는 날마다 원금을 줄인다 (lib/loan.ts) */
  loan?: LoanInfo
  /** 예적금만 — 매달 넣는 돈이 있으면 넣는 날마다 잔액을 늘린다 (lib/saving.ts, 2026-11-24) */
  saving?: SavingPlan
}

export interface AssetSnapshot {
  ym: string // 월 단위 스냅샷
  items: AssetItem[]
}

export interface OccasionEntry {
  // 경조사/연간비 기록
  id: string
  date: string // "2026-05-18"
  category: string // 가족경조사/지인경조사/기타
  title: string
  amount: number
}

export interface Confession {
  // 일일 고백 = 지출/수입 1건. 습관·잔소리용 로그이며 월간 정산과 완전 분리.
  id: string
  memberNo: 1 | 2
  category: string
  kind: CategoryGroup
  amount: number // 원
  note?: string // 선택적 한 마디 (예: "회식 대신 집밥")
  // 누구 카드로 썼는지 (1|2). 연말정산 카드 공제는 명의자 기준으로 계산돼서,
  // 이게 쌓이면 '오늘 누구 카드를 쓸까'를 실제 사용액으로 판단할 수 있다.
  cardOwner?: 1 | 2
  /** 현금으로 낸 지출 (2026-10-21 의견: "현금으로 쓴 건 기록 못 하나요?") — 카드 주인은 비워 둔다 */
  cash?: boolean
  /**
   * 공동 지출. 부부 공동 생활비처럼 한 사람 것으로 가를 수 없는 돈.
   * memberNo에는 '적은 사람'이 들어간다 — 정산은 사람별이라 누군가의 몫으로는 잡혀야 하고,
   * 적은 사람이 정산 때 자기 항목으로 넣는 게 가장 자연스럽다.
   */
  shared?: boolean
  /**
   * 아이 앞으로 들어온 돈 (2026-10-27) — 설정의 자녀 이름. 수입 기록에만 붙는다.
   * childKeep: 아이 통장에 모아요(true, 기본) / 살림에 보태요(false)
   * gift: 부모·조부모가 준 돈 — 미성년 자녀 증여재산공제(10년 2,000만원) 누적에 센다
   */
  child?: string
  childKeep?: boolean
  gift?: boolean
  createdAt: string // ISO
}

export type Categories = Record<CategoryGroup, string[]>

export interface AppData {
  profile: Profile
  ledgers: MonthlyLedger[]
  snapshots: AssetSnapshot[]
  occasions: OccasionEntry[]
  categories: Categories
  /**
   * 소비 기록 전부 (2026-11-19 점검). 예전 백업엔 없었는데, 가져오기는 서버 기록을 다 지워서
   * 백업을 가져오면 소비 기록이 영영 사라졌다. 없는 옛 백업을 가져오면 기록은 건드리지 않는다.
   */
  confessions?: Confession[]
  /** 기록 화면이 배운 말 → 분류 */
  aliases?: Record<string, string>
}
