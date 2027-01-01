import { describe, expect, it } from 'vitest'
import { cleanMerchant, parseAutoLog } from './autoLogParse'

// 받은 시각: 2026-12-19 18:43 (한국)
const RECEIVED = new Date('2026-12-19T09:43:00Z')
const ok = (raw: string) => {
  const r = parseAutoLog(raw, RECEIVED)
  if (!r.ok) throw new Error(`못 읽음: ${r.reason}`)
  return r.item
}

describe('결제 알림 읽기 — 설계안 예시', () => {
  it('국민카드 문자 (Web발신·지점 포함)', () => {
    const it = ok(
      '[Web발신]\nKB국민카드 4809 승인\n12,500원 일시불\n12/19 18:42 스타벅스 세종해밀점',
    )
    expect(it).toMatchObject({
      amount: 12500,
      merchant: '스타벅스',
      hint: '카페',
      pay: 'KB국민카드',
    })
    expect(it.paidAt).toBe('2026-12-19T09:42:00.000Z')
  })

  it('카드사 앱 푸시 네 가지', () => {
    expect(ok('[KB국민] 12/19 18:42 4809카드 12,500원 일시불 승인 스타벅스')).toMatchObject({
      amount: 12500,
      merchant: '스타벅스',
    })
    expect(
      ok('[신한카드] 12/19 13:10 승인 홍길동님 24,000원(일시불) 파리바게뜨세종점'),
    ).toMatchObject({
      amount: 24000,
      merchant: '파리바게뜨',
      hint: '식비',
      pay: '신한카드',
    })
    expect(ok('하나카드(1234)승인 15,800원 일시불 12/19 12:05 (주)우아한형제들')).toMatchObject({
      amount: 15800,
      merchant: '배달의민족',
      hint: '배달',
      pay: '하나카드',
    })
    expect(ok('[현대카드] 승인 32,000원 일시불 12/19 19:20 대왕마트')).toMatchObject({
      amount: 32000,
      merchant: '대왕마트',
      hint: '식비',
    })
  })

  it('간편결제 세 가지 — 괄호 안이 가게', () => {
    expect(ok('[카카오페이] 8,900원 결제 완료 (이디야커피)')).toMatchObject({
      amount: 8900,
      merchant: '이디야커피',
      hint: '카페',
      pay: '카카오페이',
    })
    expect(ok('[네이버페이] 19,800원 결제되었습니다. (쿠팡)')).toMatchObject({
      amount: 19800,
      merchant: '쿠팡',
      hint: '생활용품',
      pay: '네이버페이',
    })
    expect(ok('[토스] 14,500원 출금 (배달의민족)')).toMatchObject({
      amount: 14500,
      merchant: '배달의민족',
      hint: '배달',
    })
  })

  it('날짜가 없으면 받은 시각', () => {
    expect(ok('[카카오페이] 8,900원 결제 완료 (이디야커피)').paidAt).toBe(RECEIVED.toISOString())
  })

  it('1월 초에 받은 12월 31일 결제는 작년', () => {
    const r = parseAutoLog(
      '[현대카드] 승인 5,000원 일시불 12/31 23:50 GS25',
      new Date('2027-01-01T01:00:00Z'),
    )
    expect(r.ok && r.item.paidAt).toBe('2026-12-31T14:50:00.000Z')
  })
})

describe('지출로 넣지 않는 알림', () => {
  it('취소는 금액과 함께 따로 알린다', () => {
    expect(parseAutoLog('[KB국민] 12/19 18:50 12,500원 승인취소 스타벅스', RECEIVED)).toEqual({
      ok: false,
      reason: 'cancel',
      amount: 12500,
    })
  })
  it('거절·인증번호', () => {
    expect(parseAutoLog('[신한카드] 한도초과로 승인 거절 30,000원', RECEIVED)).toMatchObject({
      ok: false,
      reason: 'not_payment',
    })
    expect(parseAutoLog('[KB국민] 인증번호 [123456]를 입력해 주세요', RECEIVED)).toMatchObject({
      ok: false,
    })
  })
  it('이체·입금은 옮긴 돈', () => {
    expect(parseAutoLog('[토스] 500,000원 이체 완료 (홍길동)', RECEIVED)).toMatchObject({
      ok: false,
      reason: 'transfer',
    })
    expect(parseAutoLog('[카카오뱅크] 입금 2,000,000원 급여', RECEIVED)).toMatchObject({
      ok: false,
      reason: 'transfer',
    })
  })
  it('카드값 청구·출금은 지출로 또 적지 않는다 (2027-01-02)', () => {
    for (const raw of [
      '[신한카드] 결제대금 1,200,000원 출금 완료',
      '[KB국민카드] 1/14 결제예정금액 2,345,000원',
      '[현대카드] 1월 청구금액 540,300원',
      '[삼성카드] 이번 달 결제하실 금액은 812,000원입니다',
      '[토스] 카드대금 300,000원 출금',
      '[롯데카드] 이용대금 명세서 410,000원 승인내역 보기',
      '[네이버페이] 환불 완료 23,000원',
      '(광고) 결제하면 3,000원 캐시백',
    ])
      expect(parseAutoLog(raw, RECEIVED), raw).toMatchObject({ ok: false, reason: 'not_payment' })
  })
  it('페이 머니 충전은 옮긴 돈, 전기차 충전소는 쓴 돈', () => {
    expect(parseAutoLog('[카카오페이] 50,000원 충전 결제 완료', RECEIVED)).toMatchObject({
      ok: false,
      reason: 'transfer',
    })
    expect(ok('[현대카드] 승인 12,400원 일시불 12/19 19:20 강남전기차충전소').amount).toBe(12400)
  })
  it('승인 알림에 결제예정금액이 같이 와도 승인 금액을 적는다', () => {
    expect(
      ok('[삼성카드] 승인 12,000원 일시불 12/19 19:20 대왕마트 결제예정금액 345,000원').amount,
    ).toBe(12000)
  })
  it('금액이 없으면 못 읽음', () => {
    expect(parseAutoLog('안녕하세요 이벤트 안내', RECEIVED)).toEqual({
      ok: false,
      reason: 'no_amount',
    })
  })
})

describe('금액 고르기', () => {
  it('누적·잔액 금액은 건너뛴다', () => {
    expect(ok('[우리카드] 누적 1,250,000원 승인 9,000원 일시불 12/19 08:10 김밥천국').amount).toBe(
      9000,
    )
  })
})

describe('가게 이름 정리', () => {
  it('병원·약국은 일반 이름', () => {
    expect(cleanMerchant('행복한약국')).toBe('약국')
    expect(cleanMerchant('튼튼소아과의원')).toBe('소아청소년과')
    expect(cleanMerchant('맑은이비인후과')).toBe('이비인후과')
  })
  it('띄어 쓴 지점은 뗀다', () => {
    expect(cleanMerchant('동네빵집 도담점')).toBe('동네빵집')
    expect(cleanMerchant('(주)대왕마트')).toBe('대왕마트')
  })

  it('우리카드(WON) 알림 — 제목 「승인내역」과 누적 금액 사이 「/」를 가게로 읽지 않는다 (2026-12-20)', () => {
    const r = parseAutoLog(
      '승인내역\n[일시불.승인(4879)]12/20 00:02\n5,960원 / 누적:362,630원\n쿠팡',
      new Date('2026-12-20T00:03:00+09:00'),
    )
    expect(r.ok && r.item.amount).toBe(5960)
    expect(r.ok && r.item.merchant).toBe('쿠팡')
    const c = parseAutoLog(
      '승인내역\n[일시불.취소(4879)]12/20 00:02\n5,960원 / 누적:356,670원\n쿠팡',
    )
    expect(c).toMatchObject({ ok: false, reason: 'cancel', amount: 5960 })
  })

  it('NH농협카드 알림 — 가린 카드번호·이름은 빼고, 가게가 결제 서비스뿐이면 그걸로 (2026-12-20)', () => {
    const r = parseAutoLog(
      'NH농협카드\nNH카드9*0*승인\n박*영\n51,500원 일시불\n12/20 00:10\n네이버페이\n총누적 1,234,000원',
      new Date('2026-12-20T00:11:00+09:00'),
    )
    expect(r.ok && r.item.amount).toBe(51500)
    expect(r.ok && r.item.merchant).toBe('네이버페이')
    const r2 = parseAutoLog(
      'NH카드9*0*승인\n박*영\n12,000원 일시불\n12/20 12:10\n이디야커피 세종점',
    )
    expect(r2.ok && r2.item.merchant).toBe('이디야커피')
  })

  it('신한카드 알림 — 칸 이름(승인금액·가맹점명)은 가게로 읽지 않는다 (2026-12-23)', () => {
    const r = parseAutoLog(
      '신한카드\n[신한카드(1945)승인] 장*빈\n- 승인금액: 9,000원(일시불)\n- 승인일시: 12/22 18:10\n- 가맹점명: 주식회사 아성다이소\n- 누적금액: 512,000원',
      new Date('2026-12-22T18:11:00+09:00'),
    )
    expect(r).toEqual({
      ok: true,
      item: {
        amount: 9000,
        merchant: '다이소',
        hint: '생활용품',
        pay: '신한카드',
        paidAt: '2026-12-22T09:10:00.000Z',
      },
    })
    const cut = parseAutoLog('[신한카드(1945)승인] 장*빈 - 승인금액: 9,000원(일시불) 스타벅스')
    expect(cut.ok && cut.item.merchant).toBe('스타벅스')
  })
})
