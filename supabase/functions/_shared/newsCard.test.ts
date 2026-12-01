import { describe, expect, it } from 'vitest'
import { cardData, cardDay, ogCard, storyCard } from './newsCard'

const MARKET = {
  kind: 'market' as const,
  title: '국내 주식 마감 시황',
  post_date: '2026-11-30',
  body: [
    '🔰 한 줄 정리',
    '외국인이 하루에 2조 9천억 원어치를 순매수했어요.',
    '코스피는 6.21% 오른 5,221로 마감했습니다.',
    '',
    '💌왜?',
    '오늘 아침 증안펀드 납입이 시작됐어요.',
    '펀드 규모도 더 키우기로 했죠.',
    '',
    '두 번째 문단',
    '',
    '📁자세한 내용은 원문 참고',
    '',
    'KOSPI 5,221.17 (+6.21%)',
    'KOSDAQ 736.55 (+3.89%)',
    '',
    '1. 소제목',
    '· 삼성전자 7% 상승',
  ].join('\n'),
}

const NEWS = {
  kind: 'news' as const,
  title: '오늘의 경제 뉴스',
  post_date: '2026-11-30',
  body: [
    '🔰 오늘 딱 하나만 읽는다면',
    '부동산 1번 뉴스, 월세가 대세가 됐어요.',
    '',
    '■ 주식',
    '',
    '1. 코스피 5000선 탈환 갈림길',
    '→ 코스피 4.3% 올라',
    'https://n.news.naver.com/a/1',
    '',
    '■ 부동산',
    '',
    '1. 서울 전월세 10명 중 7명은 월세',
    'https://n.news.naver.com/a/2',
  ].join('\n'),
}

describe('오늘의 경제 위쪽 캡처 (2026-12-01 결영: 텔레그램에 캡처 한 장 + 링크)', () => {
  it('증시 글 — 한 줄 정리, 오늘의 숫자, 왜? 첫 문단', () => {
    const d = cardData(MARKET)
    expect(d.day).toBe('2026년 11월 30일 (월)')
    expect(d.kindLabel).toBe('증시 정리')
    expect(d.boxLabel).toBe('한 줄 정리')
    expect(d.boxLines).toHaveLength(2)
    expect(d.stats).toEqual([
      { name: 'KOSPI', value: '5,221.17', change: '+6.21%' },
      { name: 'KOSDAQ', value: '736.55', change: '+3.89%' },
    ])
    expect(d.why).toBe('오늘 아침 증안펀드 납입이 시작됐어요. 펀드 규모도 더 키우기로 했죠.')
  })

  it('뉴스 글 — 추천 기사(앞머리 뗌)와 분야별 기사 제목', () => {
    const d = cardData(NEWS)
    expect(d.boxLabel).toBe('오늘의 추천 기사')
    expect(d.boxLines).toEqual(['월세가 대세가 됐어요.'])
    expect(d.news).toEqual([
      { section: '주식', headlines: ['코스피 5000선 탈환 갈림길'] },
      { section: '부동산', headlines: ['서울 전월세 10명 중 7명은 월세'] },
    ])
  })

  it('그림 요소 크기 — 사진 1080x1350, 미리보기 1200x630', () => {
    expect(storyCard(cardData(MARKET)).props.style).toMatchObject({ width: 1080, height: 1350 })
    expect(ogCard(cardData(NEWS)).props.style).toMatchObject({ width: 1200, height: 630 })
    expect(cardDay('2026-12-01')).toBe('2026년 12월 1일 (화)')
  })
})
