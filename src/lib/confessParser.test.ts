import { describe, expect, it } from 'vitest'
import { DEFAULT_CATEGORIES } from './constants'
import { extractAmount, parseConfessionText } from './confessParser'

const cats = DEFAULT_CATEGORIES

describe('extractAmount — 금액 표기', () => {
  it('쉼표 숫자: 12,000원', () => {
    expect(extractAmount('택시 12,000원')).toEqual({
      amount: 12_000,
      rest: '택시',
    })
  })
  it('천 단위: 9천원', () => {
    expect(extractAmount('김밥 9천원')?.amount).toBe(9_000)
  })
  it('만+천 조합: 1만2천', () => {
    expect(extractAmount('숙소 1만2천')?.amount).toBe(12_000)
  })
  it('만 단독: 3만', () => {
    expect(extractAmount('치킨 3만')?.amount).toBe(30_000)
  })
  it('단위어 단독: 만원', () => {
    expect(extractAmount('커피 만원')?.amount).toBe(10_000)
  })
  it('소수 조합: 1.5만', () => {
    expect(extractAmount('회식 1.5만')?.amount).toBe(15_000)
  })
  it('원 붙은 작은 금액: 500원', () => {
    expect(extractAmount('사탕 500원')?.amount).toBe(500)
  })
  it('단위 없는 맨숫자 1000 이상만: 5500', () => {
    expect(extractAmount('커피 5500')?.amount).toBe(5_500)
    expect(extractAmount('커피 2잔')).toBeNull()
  })
  it('순한글 금액도 읽는다: 만이천원', () => {
    expect(extractAmount('택시 만이천원')?.amount).toBe(12_000)
  })
  it('숫자 여러 개면 금액 쪽 채택: 2명이서 3만원', () => {
    expect(extractAmount('2명이서 3만원')?.amount).toBe(30_000)
  })
})

describe('parseConfessionText — 카테고리 매칭', () => {
  it('카테고리명 직접 포함', () => {
    const r = parseConfessionText('배달 2만3천원', cats)
    expect(r.entries[0]).toMatchObject({
      category: '배달',
      kind: 'variable',
      amount: 23_000,
    })
  })
  it('내장 별칭: 점심→외식, 커피→카페, 택시→교통', () => {
    const r = parseConfessionText('점심 9천원, 커피 5,500원, 택시 12,000원', cats)
    expect(r.entries.map((e) => e.category)).toEqual(['외식', '카페', '교통'])
    expect(r.entries.map((e) => e.amount)).toEqual([9_000, 5_500, 12_000])
  })
  it('학습 별칭이 내장보다 우선', () => {
    const r = parseConfessionText('커피 5000원', cats, { 커피: '식비' })
    expect(r.entries[0].category).toBe('식비')
  })
  it('매칭 실패 → 기타 + matched:false + 원문 note', () => {
    const r = parseConfessionText('뽑기 3천원', cats)
    expect(r.entries[0]).toMatchObject({
      category: '기타',
      matched: false,
      note: '뽑기',
    })
  })
  it('금액 없는 조각은 skipped로', () => {
    const r = parseConfessionText('오늘 너무 힘들었다, 커피 5천원', cats)
    expect(r.skipped).toEqual(['오늘 너무 힘들었다'])
    expect(r.entries).toHaveLength(1)
  })
  it('줄바꿈·그리고 구분자', () => {
    const r = parseConfessionText('마트 3만원\n영화 15000원 그리고 주유 5만원', cats)
    expect(r.entries.map((e) => e.category)).toEqual(['식비', '문화생활', '자동차'])
  })
  // 음성인식은 쉼표를 넣어주지 않는다 — 실제 사용 중 발견된 케이스
  it('쉼표 없이 말한 두 건을 각각 인식한다', () => {
    const r = parseConfessionText('점심 9000원 커피 5500원', cats)
    expect(r.entries).toHaveLength(2)
    expect(r.entries.map((e) => e.category)).toEqual(['외식', '카페'])
    expect(r.entries.map((e) => e.amount)).toEqual([9000, 5500])
    expect(r.entries.map((e) => e.note)).toEqual(['점심', '커피'])
  })

  it('쉼표 없이 말한 세 건도 각각 인식한다', () => {
    const r = parseConfessionText('점심 9천원 택시 12000원 넷플릭스 17000원', cats)
    expect(r.entries.map((e) => e.category)).toEqual(['외식', '교통', '구독'])
    expect(r.entries.map((e) => e.amount)).toEqual([9000, 12000, 17000])
  })

  it('조사가 붙어도 이름을 뽑아낸다', () => {
    const r = parseConfessionText('점심에 9000원 커피는 5500원', cats)
    expect(r.entries.map((e) => e.category)).toEqual(['외식', '카페'])
  })

  it('어순이 뒤집혀도(금액 먼저) 이름을 찾는다', () => {
    const r = parseConfessionText('9000원 점심', cats)
    expect(r.entries[0]).toMatchObject({ category: '외식', amount: 9000 })
  })

  it('한 건은 그대로 한 건 (다건 분리가 오작동하지 않음)', () => {
    const r = parseConfessionText('택시 12,000원', cats)
    expect(r.entries).toHaveLength(1)
    expect(r.entries[0]).toMatchObject({ category: '교통', amount: 12000 })
  })

  it('택시·버스는 교통 칸이 없는 집이면 자동차, 배운 말이 있으면 그 말대로 (2026-12-22)', () => {
    const old = {
      ...cats,
      variable: cats.variable.filter((c) => c !== '교통'),
    }
    expect(parseConfessionText('버스 1500원', old).entries[0].category).toBe('자동차')
    const named = { ...old, variable: [...old.variable, '교통비'] }
    expect(parseConfessionText('버스 1500원', named).entries[0].category).toBe('교통비')
    expect(parseConfessionText('택시 9천원', cats, { 택시: '식비' }).entries[0].category).toBe(
      '식비',
    )
    expect(parseConfessionText('주유 5만원', cats).entries[0].category).toBe('자동차')
  })

  it("'3만 5천원' 같은 복합 표기는 한 건으로 본다", () => {
    const r = parseConfessionText('회식 3만 5천원', cats)
    expect(r.entries).toHaveLength(1)
    expect(r.entries[0].amount).toBe(35000)
  })

  it('고정지출 별칭: 넷플릭스→구독', () => {
    const r = parseConfessionText('넷플릭스 17,000원', cats)
    expect(r.entries[0]).toMatchObject({ category: '구독', kind: 'fixed' })
  })
  it("'기타'를 지운 가구에선 폴백이 실재하는 첫 카테고리", () => {
    const custom = { ...cats, variable: ['배달', '카페'] } // 기타 없음
    const r = parseConfessionText('택시 3천원', custom)
    expect(r.entries[0]).toMatchObject({ category: '배달', matched: false })
  })
})

describe('한글 숫자 금액', () => {
  // 제보 재현: "마트 오만 5000원"을 적었는데 5,000원만 잡혔다
  it('한글과 숫자가 섞여도 합쳐서 읽는다: 오만 5000원 = 55,000', () => {
    expect(extractAmount('마트 오만 5000원')?.amount).toBe(55_000)
    expect(extractAmount('마트 오만 5000원')?.rest).toBe('마트')
  })

  it('순한글 수사를 읽는다', () => {
    expect(extractAmount('마트 오만원')?.amount).toBe(50_000)
    expect(extractAmount('커피 구천원')?.amount).toBe(9_000)
    expect(extractAmount('장보기 삼만오천원')?.amount).toBe(35_000)
    expect(extractAmount('월세 십만원')?.amount).toBe(100_000)
    expect(extractAmount('선물 이십만원')?.amount).toBe(200_000)
  })

  it('숫자와 한글 단위를 섞어 써도 된다', () => {
    expect(extractAmount('택시 3만 2천원')?.amount).toBe(32_000)
    expect(extractAmount('밥 1만2천')?.amount).toBe(12_000)
    expect(extractAmount('회식 5만 5000원')?.amount).toBe(55_000)
  })

  // 여기가 진짜 어려운 부분 — 수사가 든 평범한 말을 금액으로 읽으면 안 된다
  it('수사가 들어간 낱말은 금액이 아니다', () => {
    expect(extractAmount('천천히 걸었어요')).toBeNull()
    expect(extractAmount('친구 만나서 놀았어요')).toBeNull()
    expect(extractAmount('이만큼 아꼈어요')).toBeNull()
    expect(extractAmount('고기만두 사먹음')).toBeNull()
  })

  it('낱말 사이에 있어도 진짜 금액은 찾아낸다', () => {
    expect(extractAmount('친구 만나서 밥 2만원')?.amount).toBe(20_000)
    expect(extractAmount('고기만두 3000원')?.amount).toBe(3_000)
  })

  it('한글 금액 두 건도 각각 나눈다', () => {
    const r = parseConfessionText('점심 만원 커피 오천원', cats)
    expect(r.entries.map((e) => e.amount)).toEqual([10_000, 5_000])
    expect(r.entries.map((e) => e.category)).toEqual(['외식', '카페'])
  })
})

describe('들어온 돈 알아듣기 (2026-10-27 아동수당·용돈)', () => {
  const cats = {
    income: ['주수입', '부수입', '투자수익', '아동수당·지원금', '용돈·선물', '기타'],
    saving: [],
    investment: [],
    fixed: ['보험', '통신', '용돈'],
    variable: ['식비', '기타'],
  }
  it('아동수당·부모급여는 지원금, 세뱃돈·받은 용돈은 용돈·선물', () => {
    const r = parseConfessionText(
      '아동수당 10만원, 할머니가 세뱃돈 5만원, 엄마가 용돈 20만원 주심',
      cats,
    )
    expect(r.entries.map((e) => [e.kind, e.category, e.amount])).toEqual([
      ['income', '아동수당·지원금', 100_000],
      ['income', '용돈·선물', 50_000],
      ['income', '용돈·선물', 200_000],
    ])
  })
  it('그냥 용돈은 여전히 쓴 돈(고정비 용돈)', () => {
    expect(parseConfessionText('용돈 5만원', cats).entries[0]).toMatchObject({
      kind: 'fixed',
      category: '용돈',
    })
  })
})

describe('초보자 검수 (2026-12-22)', () => {
  const cats = {
    income: ['주수입', '부수입', '기타'],
    saving: ['적금'],
    investment: ['주식'],
    fixed: ['용돈', '통신비'],
    variable: ['식비', '카페', '생활용품', '기타'],
  }
  const p = (t: string) => parseConfessionText(t, cats)

  it('월급·보너스는 들어온 돈', () => {
    for (const t of ['월급 300만원 받음', '급여 300만원', '보너스 300만원'])
      expect(p(t).entries[0]).toMatchObject({
        kind: 'income',
        category: '주수입',
        amount: 3_000_000,
      })
    expect(p('부수입 5만원').entries[0]).toMatchObject({
      kind: 'income',
      category: '부수입',
    })
  })
  it('월급날 쓴 돈은 들어온 돈이 아니다', () => {
    for (const t of ['월급날 치킨 2만원', '월급으로 장보기 5만원', '월급쟁이식당 9천원'])
      expect(p(t).entries[0].kind).not.toBe('income')
  })
  it('환불은 표시해서 쓴 돈으로 안 적히게, 취소 수수료는 쓴 돈', () => {
    expect(p('스타벅스 환불 5000원').entries[0].refund).toBe(true)
    expect(p('항공권 취소 수수료 3만원').entries[0].refund).toBeUndefined()
    expect(p('스타벅스 -5000원').entries[0]).toMatchObject({
      minus: true,
      amount: 5000,
    })
  })
  it('너무 큰 금액은 뒷자리만 읽지 않고 뺀다', () => {
    const r = p('커피 999999999999원, 점심 9000원')
    expect(r.entries.map((e) => e.amount)).toEqual([9000])
    expect(r.tooBig).toHaveLength(1)
  })
  it('어제·3일 전·현금을 읽고 메모에선 뺀다', () => {
    const r = p('어제 마트에서 현금으로 3만원, 커피 5천원')
    expect(r.entries[0]).toMatchObject({
      daysAgo: 1,
      cash: true,
      note: '마트',
      amount: 30_000,
    })
    expect(r.entries[1].daysAgo).toBe(1)
    expect(r.entries[1].cash).toBeUndefined()
    expect(p('3일 전 점심 9000원').entries[0]).toMatchObject({
      daysAgo: 3,
      amount: 9000,
    })
  })
  it('오늘의집은 가게 이름이라 그대로', () => {
    expect(p('오늘의집 3만원').entries[0].note).toBe('오늘의집')
  })
})

describe('초보자가 49건 적어 본 뒤 (2027-01-01) — 종류', () => {
  const one = (t: string, aliases = {}) => parseConfessionText(t, cats, aliases).entries[0]

  it('부업·블로그로 번 돈은 들어온 돈', () => {
    for (const t of [
      '부업 블로그 수익 12만원',
      '블로그 수익 들어옴 12만원',
      '12만원 애드센스 수익',
      '당근 판매 3만원',
    ])
      expect([t, one(t).kind, one(t).category]).toEqual([t, 'income', '부수입'])
    expect(one('주식 배당금 5만원')).toMatchObject({
      kind: 'income',
      category: '투자수익',
    })
  })
  it('부수입 칸 이름을 바꾼 집에서도 쓴 돈으로 적지 않는다', () => {
    const custom = { ...cats, income: ['월급', '기타'] }
    expect(parseConfessionText('블로그 수익 12만원', custom).entries[0]).toMatchObject({
      kind: 'income',
      category: '기타',
    })
  })
  it('수익·수입이라는 글자가 들어가도 산 물건은 쓴 돈', () => {
    expect(one('당근 팔찌 2만원').kind).toBe('variable')
    for (const t of [
      '수입 과자 5천원',
      '수입차 주유 7만원',
      '부업 강의 5만원',
      '블로그 강의 3만원',
    ])
      expect([t, one(t).kind]).toEqual([t, 'variable'])
  })

  it.each([
    ['관리비 15만원', 'fixed', '주거'],
    ['월세 50만원', 'fixed', '주거'],
    ['겨울 패딩 12만원', 'variable', '꾸밈'],
    ['호텔 1박 15만원', 'variable', '여행'],
    ['케이크 3만원', 'variable', '식비'],
    ['와인 2만원', 'variable', '식비'],
    ['팝콘 8천원', 'variable', '식비'],
    ['송년회 5만원', 'variable', '외식'],
    ['점심 9천원', 'variable', '외식'],
    ['회식 3만원', 'variable', '외식'],
    ['빵집 7800', 'variable', '식비'],
    ['마트 3만원', 'variable', '식비'],
    ['커피 5천원', 'variable', '카페'],
  ])('%s → %s %s', (t, kind, category) => {
    expect(one(t)).toMatchObject({ kind, category, matched: true })
  })

  it('외식 칸이 없는 집은 점심·회식을 식비로', () => {
    const old = {
      ...cats,
      variable: cats.variable.filter((c) => c !== '외식'),
    }
    expect(
      parseConfessionText('점심 9천원, 회식 3만원', old).entries.map((e) => e.category),
    ).toEqual(['식비', '식비'])
  })

  it('짧은 말보다 긴 말이 먼저 — 동물병원은 반려견, 미술학원은 육아', () => {
    expect(one('동물병원 5만원').category).toBe('반려견')
    expect(one('미술학원 10만원').category).toBe('육아')
    expect(one('참기름 8천원').category).toBe('식비')
  })
  it('고쳐 준 말을 짧은 기본 낱말이 가로채지 않는다', () => {
    expect(one('빵집 7800', { 빵집: '카페' }).category).toBe('카페')
    // 수입 칸으로 고쳐 준 것도 다음에 기억한다
    expect(one('캐시워크 5천원', { 캐시워크: '부수입' }).kind).toBe('income')
    // '겨울 패딩'을 고쳐 배운 '겨울'이 다른 말까지 끌고 가지 않게
    expect(one('겨울 호텔 15만원', { 겨울: '꾸밈' }).category).toBe('여행')
  })
})

describe('초보자가 49건 적어 본 뒤 (2027-01-01) — 메모', () => {
  const notes = (t: string) => parseConfessionText(t, cats).entries.map((e) => e.note)
  it('낱말 끝 글자를 조사로 보고 지우지 않는다', () => {
    expect(notes('배달 떡볶이 15000원')).toEqual(['배달 떡볶이'])
    expect(notes('오이 3천원, 요가 5만원, 어린이 음료 2천원, 고양이 2만원')).toEqual([
      '오이',
      '요가',
      '어린이 음료',
      '고양이',
    ])
  })
  it('진짜 조사는 그대로 뗀다', () => {
    expect(notes('점심에 9000원 커피는 5500원')).toEqual(['점심', '커피'])
    expect(notes('점심이 9000원, 커피가 5500원, 마트에서 3만원, 택시로 9천원')).toEqual([
      '점심',
      '커피',
      '마트',
      '택시',
    ])
  })
  it('구분 기호가 메모에 안 남는다', () => {
    expect(notes('마트 장 61,200원 / 빵집 7800')).toEqual(['마트 장', '빵집'])
    expect(notes('마트 장 61,200원/빵집 7800 | 커피 5천원')).toEqual(['마트 장', '빵집', '커피'])
  })
})
