import { describe, expect, it } from 'vitest'
import {
  addGoal, emptyAnswers, inviteUrl, maskMoney, matchesOf, newId, packAnswers, questionsFor, resultOf,
  roomFromSearch, toAnswers, togglePick, type Answers,
} from './yearReview'

const ID = '11111111-1111-4111-8111-111111111111'
const W: Answers = [['제주 여행', '', ''], ['가계부 쓰기', '', ''], ['', '', ''], ['안 보는 구독', '야식 배달', '']]
const H: Answers = [['적금 만기', '', ''], ['보험 정리', '', ''], ['저축', '', ''], ['안보는 구독', '무이자 할부', '']]

describe('부부 연말회고 (2026-12-27)', () => {
  it('배우자를 물을 때 조사가 맞다', () => {
    expect(questionsFor('w')[1].title).toBe('남편이 올해 잘한 일')
    expect(questionsFor('h')[1].title).toBe('아내가 올해 잘한 일')
  })

  it('링크: 번호는 # 뒤에만 있고, 받는 사람 자리로 열린다', () => {
    const url = new URL(inviteUrl(ID, 'h'))
    expect(url.pathname + url.search).toBe('/year-review')
    expect(roomFromSearch(url.hash.slice(url.hash.indexOf('?')))).toEqual({ id: ID, me: 'h' })
    expect(roomFromSearch('?r=abc&me=h')).toBeNull()
    expect(roomFromSearch(`?r=${newId()}&me=w`)?.me).toBe('w')
  })

  it('보기 누르기: 첫 빈칸에 넣고, 다시 누르면 빼고, 꽉 차면 그대로', () => {
    expect(togglePick(['가', '', ''], '저축')).toEqual(['가', '저축', ''])
    expect(togglePick(['가', '저축', ''], '저축')).toEqual(['가', '', ''])
    expect(togglePick(['가', '나', '다'], '저축')).toEqual(['가', '나', '다'])
  })

  it('띄어쓰기가 달라도 같은 답으로 본다', () => {
    expect(matchesOf(W[3], H[3])).toEqual(['안 보는 구독'])
  })

  it('서버 값이 이상해도 4×3칸, 보낼 땐 빈칸을 뺀다', () => {
    expect(toAnswers(null)).toEqual(emptyAnswers())
    expect(toAnswers([['가'], 3, [1, '나']])).toEqual([['가', '', ''], ['', '', ''], ['', '나', ''], ['', '', '']])
    expect(packAnswers([[' 가 ', '', '나'], [], [], []])[0]).toEqual(['가', '나'])
  })

  it('목표는 맨 위를 비워 두고 넣고, 이미 있거나 꽉 차면 안 넣는다', () => {
    expect(addGoal({}, '여행')).toEqual({ goal1: '여행', who1: 'b' })
    expect(addGoal({ goal0: '저축' }, '여행')).toEqual({ goal1: '여행', who1: 'b' })
    expect(addGoal({ goal0: '저축' }, '저 축')).toBeNull()
    expect(addGoal({ goal0: 'a', goal1: 'b', goal2: 'c', goal3: 'd', goal4: 'e' }, '여행')).toBeNull()
  })

  it.each([
    ['1,500만원 모으기', '○○원 모으기'],
    ['1억 2천 모으기', '○○원 모으기'],
    ['배달비 월 20만원', '배달비 월 ○○원'],
    ['3500원 커피 끊기', '○○원 커피 끊기'],
    ['매일 1만보 걷기', '매일 1만보 걷기'],
    ['가족여행 2번', '가족여행 2번'],
  ])('금액만 가린다: %s', (a, b) => expect(maskMoney(a)).toBe(b))

  it('결과: 서로 적어 준 것이 받는 사람 이름으로, 둘 다 적은 것이 맨 앞에', () => {
    const r = resultOf(W, H, { win0: '1,200만원', goal1: '여행', who1: 'h' }, true)
    expect(r.boxes.map((b) => b.lines)).toEqual([
      ['제주 여행', '적금 만기'],
      ['남편: 가계부 쓰기', '아내: 보험 정리'],
      ['모은 돈: ○○원'],
      ['안 보는 구독', '야식 배달', '무이자 할부'],
    ])
    expect(r.goals).toEqual([{ text: '여행', owner: 'h' }])
  })
})
