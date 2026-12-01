// ── 자료 나눔 수익 칸 (2026-11-30) ──
// 결영 선택: 원팀프로젝트 · 쿠팡 파트너스 · 광고칸 · 상담 연결 (단톡방 칸 대신).
// - 첫 화면: 원팀프로젝트 띠 + 칸 사이 광고 한 자리(지금은 우리 상담, 협찬이 들어오면 AD_SLOTS에 한 줄)
// - 글 맨 끝: 내집마련 → 1:1 상담 / 재테크 → 원팀(원래 있던 원팀 카드) / 그 밖 → 결영이네가 고른 쿠팡 상품
import { SHARES, type ShareItem } from './shares'

/** components/CalcShell과 같은 주소 (lib에서 컴포넌트를 부르지 않으려고 한 번 더 적는다) */
export const ONETEAM_URL = 'https://oneteamm.netlify.app'

/** 광고·협업 문의 — 메일 (2026-12-02 결영: "receipt2045@naver.com 메일 주소 안내", 전엔 인스타 DM) */
export const COLLAB_EMAIL = 'receipt2045@naver.com'
export const COLLAB_URL = `mailto:${COLLAB_EMAIL}?subject=${encodeURIComponent('[광고·협업 문의] ')}`

export const COUPANG_DISCLOSURE =
  '이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.'

export interface CoupangPick {
  /** 이 상품이 나온 자료 slug — 그 글 맨 끝에선 먼저 보인다 */
  from: string
  name: string
  price: string
  note: string
  url: string
}

/** 자료 본문에서 고른 상품 그대로 (가격은 모락셀라 11-17, 치약 파우치 11-21 쿠팡 기준) */
export const COUPANG_PICKS: CoupangPick[] = [
  {
    from: 'moraxella',
    name: '랩신 냄새제거 부스터 무향 캡슐 25개입',
    price: '12,350원',
    note: '수건 쉰내 — 저희가 실제로 산 것',
    url: 'https://link.coupang.com/re/AFFSDP?lptag=AF0616599&subid=moabuli&pageKey=8812083389&itemId=25679476355&vendorItemId=92668851485&traceid=V0-153-6daa5bfb9dd864bb&requestid=20261127144627646249228251&token=31850C%7CMIXED&pt=0&slot=4',
  },
  {
    from: 'toothpaste',
    name: '더트웰브 2단계 토들러 칫솔 12개입',
    price: '23,800원',
    note: '어린이집 양치 파우치 — 여분 넣어 두기 좋아요',
    url: 'https://link.coupang.com/a/iP7Ny3ETw4',
  },
  {
    from: 'toothpaste',
    name: '어린이 투명 양치컵 칫솔케이스',
    price: '8,400원',
    note: '뚜껑이 그대로 양치컵이 돼요',
    url: 'https://link.coupang.com/a/iP80Ed467E',
  },
  {
    from: 'moraxella',
    name: '리큐 모락셀라 악취케어 캡슐 40개입',
    price: '12,590원',
    note: '비교한 6종 중 개당 가장 싸요',
    url: 'https://link.coupang.com/re/AFFSDP?lptag=AF0616599&subid=moabuli&pageKey=9726339807&itemId=29106390585&vendorItemId=92229485381&traceid=V0-153-397cecce61fa632c&requestid=20261127144639423082792860&token=31850C%7CMIXED&pt=0&slot=5',
  },
  {
    from: 'toothpaste',
    name: '프리쉐 휴대용 칫솔살균기',
    price: '13,900원',
    note: '파우치에 눕혀 넣는 슬림형',
    url: 'https://link.coupang.com/a/iP7FPW2YWO',
  },
]

/** 이 글에서 고른 것이 있으면 그것만('이 글에서 고른 것'이라 섞지 않는다), 없으면 다른 글에서 */
export function picksFor(item: ShareItem | undefined, n = 3): CoupangPick[] {
  const own = COUPANG_PICKS.filter((p) => p.from === item?.slug)
  if (own.length || !item) return (own.length ? own : COUPANG_PICKS).slice(0, n)
  // 그 글 상품이 없으면 같은 분야 글에서 고른 것만 — 육아휴직 글 끝에 수건 세제가 떴다 (2026-12-01 점검)
  const sameCategory = new Set(SHARES.filter((s) => s.category === item.category).map((s) => s.slug))
  return COUPANG_PICKS.filter((p) => sameCategory.has(p.from)).slice(0, n)
}

export type Offer = 'consult' | 'oneteam' | 'coupang'

/** 글 맨 끝에 붙일 것 — 그 글을 읽은 사람이 바로 필요한 것 */
export function offerFor(item: ShareItem): Offer {
  if (item.category === '내집마련') return 'consult'
  if (item.category === '재테크') return 'oneteam'
  return 'coupang'
}

export interface AdSlot {
  id: string
  kicker: string
  title: string
  sub: string
  cta: string
  /** 앱 안 주소 */
  to?: string
  /** 바깥 주소 — 협찬이면 여기 */
  href?: string
}

/** 칸 사이 광고 자리 — 협찬이 들어오면 한 줄 더하면 날마다 돌아가며 보인다 */
export const AD_SLOTS: AdSlot[] = [
  {
    id: 'consult',
    kicker: '결영이네 1:1 상담',
    title: '우리집 숫자로 내집마련 순서 짜기',
    sub: '대출·청약·매매, 뭘 먼저 할지 1:1로 같이 봐요',
    cta: '상담 신청하기',
    to: '/consult',
  },
]

export const adOfDay = (now: Date = new Date()): AdSlot =>
  AD_SLOTS[Math.floor(now.getTime() / 86_400_000) % AD_SLOTS.length]
