import { describe, expect, it } from 'vitest'
import {
  boldNumbers,
  paragraphs,
  parseDetail,
  parsePick,
  parseStatRow,
  splitPost,
} from './postArticle'

const MARKET = [
  '🔰 한 줄 정리',
  '외국인이 하루에 2조 9천억 원어치를 순매수했어요.',
  '코스피는 6.21% 오른 5,221로 마감했습니다.',
  '',
  '💌왜?',
  '오늘 아침 증안펀드 납입이 시작됐어요.',
  '그래서 낮 12시쯤 매수 사이드카가 걸렸고',
  'SK하이닉스는 11% 넘게 올랐습니다.',
  '',
  '💗우리 부부 계좌는 어떻게?',
  '재밌는 건 장 마감 10분 전엔 4.95%였다는 거예요.',
  '',
  '📖 오늘의 단어',
  '리밸런싱',
  '지수나 펀드가 종목 비중을 정기적으로 다시 맞추는 거예요.',
  '',
  '📁자세한 내용은 원문 참고',
  '',
  'KOSPI 5,221.17 (+6.21%)',
  'KOSDAQ 736.55 (+3.89%)',
  '',
  '1. 증안펀드 확대·외국인 2.9조 순매수에 코스피 5,200선 탈환',
  '· 삼성전자 7%, SK하이닉스 11% 넘게 상승',
  '  → SK하이닉스 하루 자사주 매수 주문 35만→70만 주로 확대',
  '',
  '2. 반도체 쏠림 속 양자보안 급등',
  '· 반도체 → 외국인 순매수의 81%가 삼성전자·SK하이닉스에 집중',
  '· 원·달러 환율 → 오후 3시 30분 기준 1,324.8원',
].join('\n')

describe('오늘의 경제 글 → 어피티식 칸 (2026-12-01)', () => {
  it('절 머리 이모지로 칸을 나누고 종류를 붙인다', () => {
    const s = splitPost(MARKET)
    expect(s.map((x) => x.kind)).toEqual(['lead', 'why', 'us', 'word', 'detail'])
    expect(s[1].title).toBe('왜?')
    expect(s[2].title).toBe('우리 부부 계좌는 어떻게?')
  })

  it('카톡에서 끊어 쓴 줄은 한 문단으로 잇는다', () => {
    const why = splitPost(MARKET)[1]
    expect(paragraphs(why.lines)).toEqual([
      '오늘 아침 증안펀드 납입이 시작됐어요. 그래서 낮 12시쯤 매수 사이드카가 걸렸고 SK하이닉스는 11% 넘게 올랐습니다.',
    ])
  })

  it('원문 칸 — 지수 줄은 숫자판 하나로, 번호는 소제목, 점은 목록, →는 덧붙임', () => {
    const { stats, blocks } = parseDetail(splitPost(MARKET)[4].lines)
    expect(stats).toHaveLength(1)
    expect(stats[0].items).toEqual([
      { name: 'KOSPI', value: '5,221.17', change: '+6.21%', note: null },
      { name: 'KOSDAQ', value: '736.55', change: '+3.89%', note: null },
    ])
    expect(blocks[0]).toEqual({
      t: 'h3',
      no: '1',
      text: '증안펀드 확대·외국인 2.9조 순매수에 코스피 5,200선 탈환',
    })
    expect(blocks[1]).toMatchObject({
      t: 'li',
      label: null,
      subs: ['SK하이닉스 하루 자사주 매수 주문 35만→70만 주로 확대'],
    })
    expect(blocks[3]).toMatchObject({ t: 'li', label: '반도체' })
    expect(blocks[4]).toMatchObject({ t: 'li', label: '원·달러 환율' })
  })

  it('미국 증시 숫자 줄 — 이름표·종가 기준 메모·단위 있는 값', () => {
    expect(parseStatRow('- 주요 종목: 마이크론(+7.3%), 엔비디아(-3.9%)')).toEqual({
      label: '주요 종목',
      items: [
        { name: '마이크론', value: null, change: '+7.3%', note: null },
        { name: '엔비디아', value: null, change: '-3.9%', note: null },
      ],
    })
    expect(parseStatRow('- 다우 (+0.3%), 나스닥 (-0.6%) (11/25 종가 기준)')?.items[1]).toEqual({
      name: '나스닥',
      value: null,
      change: '-0.6%',
      note: '11/25 종가 기준',
    })
    expect(parseStatRow('- WTI 83.1달러, 미 10년물 금리 4.93%, 달러/원 1,337.9원')?.items).toEqual([
      { name: 'WTI', value: '83.1달러', change: null, note: null },
      { name: '미 10년물 금리', value: '4.93%', change: null, note: null },
      { name: '달러/원', value: '1,337.9원', change: null, note: null },
    ])
    expect(parseStatRow('간밤 미국장은 추수감사절로 쉬었다')).toBeNull()
  })

  it('뉴스 글 — 추천 기사와 ■ 분야 칸', () => {
    const s = splitPost(
      '🔰 오늘 딱 하나만 읽는다면\n부동산 1번 뉴스, 월세가 대세가 됐어요.\n\n■ 주식\n\n1. 제목\n→ 메모\nhttps://n.news.naver.com/a/1',
    )
    expect(s.map((x) => [x.kind, x.title])).toEqual([
      ['pick', '오늘 딱 하나만 읽는다면'],
      ['news', '주식'],
    ])
    expect(parsePick(s[0].lines)).toEqual({
      section: '부동산',
      no: 1,
      text: '월세가 대세가 됐어요.',
    })
  })

  it('머리 없는 옛 글은 text 한 칸', () => {
    expect(splitPost('첫째 줄\n둘째 줄').map((x) => x.kind)).toEqual(['text'])
  })

  it('숫자+단위만 굵게 — 시각·단위 없는 숫자는 그대로', () => {
    const b = boldNumbers('외국인이 2조 9천억 원어치, 코스피 6.21% 올라 5,221로, 낮 12시쯤').filter(
      (p) => p.b,
    )
    expect(b.map((p) => p.text)).toEqual(['2조 9천억 원', '6.21%'])
  })
})
