// 결제 알림 글 읽기 (2026-12-19) — Edge Function auto-log가 쓰고, vitest로 검사한다.
// 결영 설계안 「모아불리 결제 알림 자동 기록 연동」 3장 규칙:
//   취소·거절·인증번호는 지출로 넣지 않기 → 금액은 누적·잔액·한도 뒤 숫자 말고 첫 금액 →
//   가게 이름에서 (주)·지점·지역 빼기, 병원·약국은 일반 이름으로 → 키워드로 큰 분류 고르기.
// 알림 원문은 어디에도 남기지 않는다. 여기서 읽은 값만 저장한다.

export interface AutoLogItem {
  amount: number
  /** 지점·지역을 뺀 가게 이름. 못 찾으면 '' */
  merchant: string
  /** 키워드 사전으로 고른 큰 분류 (식비·카페·배달·생활용품·건강·육아·교통). 모르면 '' */
  hint: string
  /** 결제 수단 이름 (국민카드·카카오페이…). 모르면 '' */
  pay: string
  /** 결제 시각 ISO. 알림에 날짜·시각이 없으면 받은 시각 */
  paidAt: string
}

export type AutoLogParse =
  | { ok: true; item: AutoLogItem }
  | { ok: false; reason: 'cancel'; amount: number }
  | { ok: false; reason: 'not_payment' | 'transfer' | 'no_amount' }

const CANCEL = /취소/
// 끝의 '원 적었어요'는 모아불리가 보낸 자동 기록 알림(autoLogPush.ts)이다 (2026-12-23)
const NOT_PAYMENT =
  /거절|한도\s*초과|인증\s*번호|OTP|승인\s*불가|잔액\s*부족|비밀번호|원\s*적었어요|환불|\(광고\)/
// 카드값 청구·출금은 이미 적은 지출을 한 번 더 세는 것이다 (2027-01-02 점검 계산-3).
// 승인 알림 끝에 '결제예정금액 누적'이 붙어 오기도 해서, '승인'이 있으면 결제로 본다
const BILL = /(결제|카드|이용)\s*대금|(결제|출금|납부)\s*예정|결제\s*하실|청구\s*(금액|서|되|됩|예정)/
const APPROVED = /승인(?!\s*내역)/
// 계좌 이체·송금·충전·입금은 쓴 돈이 아니다 (아내→남편, 저축 통장으로 옮기기 등)
const TRANSFER = /이체|송금|충전|입금|자동\s*납부\s*예정/
// 페이 머니·교통카드 충전은 '결제'라는 말이 같이 있어도 옮긴 돈. 전기차 충전소에서 쓴 돈은 지출이다
const TOP_UP = /(?<!전기차?\s*|EV\s*)충전(?!\s*(소|기|서비스|사업))/

const CARD =
  /(KB\s*국민|국민|신한|삼성|현대|롯데|하나|우리|NH\s*농협|농협|NH|BC|비씨|씨티|IBK\s*기업|기업|카카오뱅크|토스뱅크|케이뱅크|수협|광주|전북|제주|경남|부산|대구|SC제일)\s*(?:카드|체크)?/
const PAY =
  /(카카오\s*페이|네이버\s*페이|토스\s*페이|토스|애플\s*페이|삼성\s*페이|페이코|PAYCO|스마일\s*페이|SSG\s*페이|L\.?\s*pay|엘페이)/i

/** 지점 이름을 떼어 낼 때 알아보는 가게 이름 — 붙여 쓴 '파리바게뜨세종점'도 잡는다 */
const BRANDS = [
  '스타벅스',
  '투썸플레이스',
  '투썸',
  '이디야커피',
  '이디야',
  '메가커피',
  '메가MGC커피',
  '컴포즈커피',
  '컴포즈',
  '빽다방',
  '할리스',
  '폴바셋',
  '커피빈',
  '파스쿠찌',
  '공차',
  '파리바게뜨',
  '뚜레쥬르',
  '배스킨라빈스',
  '던킨',
  '맥도날드',
  '버거킹',
  '롯데리아',
  '맘스터치',
  'KFC',
  '서브웨이',
  '이마트24',
  '이마트',
  '트레이더스',
  '홈플러스',
  '롯데마트',
  '하나로마트',
  '노브랜드',
  '코스트코',
  '다이소',
  '올리브영',
  'GS25',
  'GS더프레시',
  'CU',
  '세븐일레븐',
  '미니스톱',
  '교보문고',
  '쿠팡이츠',
  '쿠팡',
  '배달의민족',
  '요기요',
  '마켓컬리',
  '컬리',
]

/** 법인 이름 → 사람이 아는 이름 */
const ALIAS: Record<string, string> = {
  우아한형제들: '배달의민족',
  쿠팡이츠서비스: '쿠팡이츠',
  위대한상상: '요기요',
  아성다이소: '다이소',
  컬리: '마켓컬리',
  카카오모빌리티: '카카오T',
  씨제이올리브영: '올리브영',
  비지에프리테일: 'CU',
  지에스리테일: 'GS25',
  코리아세븐: '세븐일레븐',
}

const MEDICAL: [RegExp, string][] = [
  [/약국$/, '약국'],
  [/(소아청소년과|소아과)(의원)?$/, '소아청소년과'],
  [/이비인후과(의원)?$/, '이비인후과'],
  [/(정형외과|산부인과|피부과|안과|내과|외과|비뇨기과|가정의학과)(의원)?$/, ''],
  [/치과(의원|병원)?$/, '치과'],
  [/한의원$/, '한의원'],
  [/(의원|병원)$/, '병원'],
]

const HINTS: [RegExp, string][] = [
  [/배달의민족|요기요|쿠팡이츠|땡겨요|배달/, '배달'],
  [/스타벅스|투썸|이디야|메가.*커피|컴포즈|빽다방|할리스|폴바셋|커피|카페|공차|파스쿠찌/, '카페'],
  [/약국|의원|병원|치과|한의원|이비인후과|소아청소년과|내과|외과|피부과|안과/, '건강'],
  [/키즈|어린이집|유치원|완구|유아|베이비|아기|토이/, '육아'],
  [/버스|지하철|택시|카카오T|티머니|주유|오일|코레일|SRT|고속도로|하이패스|주차/, '교통'],
  [/다이소|올리브영|쿠팡|생활/, '생활용품'],
  [
    /마트|하나로|트레이더스|코스트코|노브랜드|정육|청과|축산|수산|파리바게뜨|뚜레쥬르|베이커리|빵|GS25|GS더프레시|CU|세븐일레븐|미니스톱|이마트24|편의점|컬리|식당|김밥|국밥|치킨|피자|버거|맥도날드|롯데리아|맘스터치|분식/,
    '식비',
  ],
]

const KST_OFFSET = 9 * 60 * 60 * 1000

/** 알림 속 "12/19 18:42" → ISO. 연도는 받은 날 기준, 앞날이 되면 작년 */
function paidAtOf(text: string, received: Date): string {
  const m = text.match(
    /(\d{1,2})\s*[/.\-월]\s*(\d{1,2})\s*일?\s*(?:\([^)]*\)\s*)?(\d{1,2}):(\d{2})/,
  )
  if (!m) return received.toISOString()
  const [mo, d, h, mi] = m.slice(1).map(Number)
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return received.toISOString()
  const kstNow = new Date(received.getTime() + KST_OFFSET)
  let year = kstNow.getUTCFullYear()
  const at = (y: number) => Date.UTC(y, mo - 1, d, h, mi) - KST_OFFSET
  if (at(year) > received.getTime() + 24 * 60 * 60 * 1000) year -= 1
  return new Date(at(year)).toISOString()
}

/** 첫 금액 — 누적·잔액·한도·포인트 바로 뒤 숫자는 건너뛴다 */
function amountOf(text: string): number {
  const re = /([\d,]{1,15})\s*원/g
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const before = text.slice(Math.max(0, m.index - 8), m.index)
    if (/누적|잔액|잔여|한도|포인트|적립|사용\s*가능|예정|청구/.test(before)) continue
    const n = Number(m[1].replace(/,/g, ''))
    if (Number.isFinite(n) && n > 0) return n
  }
  return 0
}

function payOf(text: string): string {
  const p = text.match(PAY)
  if (p) return p[1].replace(/\s/g, '')
  const c = text.match(CARD)
  if (c) return `${c[1].replace(/\s/g, '')}카드`
  return ''
}

/** 가게 이름 정리: (주) 빼기 → 법인 이름 바꾸기 → 병원·약국 일반화 → 알려진 가게는 지점 떼기 → 끝의 'OO점' 떼기 */
export function cleanMerchant(raw: string): string {
  let s = raw
    .replace(/\(주\)|㈜|주식회사|유한회사|\(유\)/g, '')
    .replace(/[[\]{}<>"'|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!s) return ''
  const compact = s.replace(/\s/g, '')
  for (const [k, v] of Object.entries(ALIAS)) if (compact.startsWith(k)) return v
  for (const [re, name] of MEDICAL) {
    const m = compact.match(re)
    if (m) return name || m[1]
  }
  const brand = BRANDS.find((b) => compact.toUpperCase().startsWith(b.toUpperCase()))
  if (brand) return brand
  const words = s.split(' ')
  if (words.length >= 2 && /(지점|점)$/.test(words[words.length - 1])) words.pop()
  s = words.join(' ')
  return s.slice(0, 30)
}

export function hintOf(merchant: string): string {
  if (!merchant) return ''
  for (const [re, h] of HINTS) if (re.test(merchant)) return h
  return ''
}

/** 금액·날짜·카드·결제 말을 걷어 내고 남은 글에서 가게 이름을 찾는다 */
function merchantOf(text: string): string {
  // '- 가맹점명: 주식회사 아성다이소'처럼 이름표가 붙어 있으면 그 칸 그대로 (신한카드, 2026-12-23)
  const named = text.match(
    /(?:가맹점명?|사용처|이용처|거래처)\s*:\s*(\S.*?)(?=\s+-\s|\s+[가-힣]{2,6}\s*:|\s*$)/,
  )
  if (named) return named[1]
  // "결제 완료 (이디야커피)"처럼 괄호 안에 가게가 있으면 그게 가게 — 카드 끝자리 (1234)는 빼고
  const paren = [...text.matchAll(/\(([^()]{2,40})\)/g)]
    .map((m) => m[1].trim())
    .filter((x) => !/^\d+$/.test(x) && !/일시불|할부|개월|^주$|^유$/.test(x))
  if (paren.length) {
    const last = paren[paren.length - 1]
    if (!/[\d,]+\s*원/.test(last)) return last
  }
  const rest = text
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\d{1,2}\s*[/.\-월]\s*\d{1,2}\s*일?\s*(\([^)]*\)\s*)?\d{1,2}:\d{2}/g, ' ')
    .replace(/(총\s*)?(누적|잔액|잔여|한도)\s*(금액)?\s*:?\s*[\d,]+\s*원/g, ' ')
    .replace(/[\d,]+\s*원/g, ' ')
    .replace(/\(\s*\d{3,4}\s*\)|\d{4}\s*(카드|\*+)?|\*{2,}\d*/g, ' ')
    // 가린 카드번호·이름(9*0*, 박*영)은 가게가 아니다 — NH농협카드 알림 (12-20)
    .replace(/\S*\*\S*/g, ' ')
    .replace(new RegExp(CARD.source, 'g'), ' ')
    .replace(new RegExp(PAY.source, 'gi'), ' ')
    // '승인금액:'·'승인일시:' 같은 칸 이름
    .replace(/(승인|이용|결제|거래|사용)\s*(금액|일시(?!불)|일자|시각|시간|번호)/g, ' ')
    .replace(
      /일시불|할부\s*\d*\s*개월|\d+\s*개월|승인|결제\s*(완료|되었습니다|됐어요)?|내역|알림|안내|출금|사용|체크|신용|카드|\S+님|Web발신|해외|국내/g,
      ' ',
    )
    .replace(/[(),.:/·|-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return rest
}

export function parseAutoLog(raw: string, received: Date = new Date()): AutoLogParse {
  const text = String(raw ?? '')
    .slice(0, 1000)
    .replace(/\[Web발신\]/g, ' ')
    .replace(/\(주\)|㈜|\(유\)/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  const amount = amountOf(text)
  if (CANCEL.test(text))
    return amount > 0
      ? { ok: false, reason: 'cancel', amount }
      : { ok: false, reason: 'not_payment' }
  if (NOT_PAYMENT.test(text)) return { ok: false, reason: 'not_payment' }
  if (BILL.test(text) && !APPROVED.test(text)) return { ok: false, reason: 'not_payment' }
  if (TOP_UP.test(text) || (TRANSFER.test(text) && !/승인|결제/.test(text)))
    return { ok: false, reason: 'transfer' }
  if (amount <= 0) return { ok: false, reason: 'no_amount' }
  // 가게 이름 없이 '네이버페이'처럼 결제 서비스만 적힌 알림은 그 서비스를 가게로
  const merchant =
    cleanMerchant(merchantOf(text)) || (text.match(PAY)?.[1].replace(/\s/g, '') ?? '')
  return {
    ok: true,
    item: {
      amount,
      merchant,
      hint: hintOf(merchant),
      pay: payOf(text),
      paidAt: paidAtOf(text, received),
    },
  }
}
