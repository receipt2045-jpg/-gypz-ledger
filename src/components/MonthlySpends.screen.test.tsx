import { beforeEach, describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import MonthlySpends from './MonthlySpends'
import { renderScreen, seedStore } from '../test/renderScreen'
import { useLedgerStore } from '../lib/store'

describe('매달 나가는 돈 카드', () => {
  beforeEach(() => seedStore({ memberNo: 2 }))
  const state = () => useLedgerStore.getState()

  it('이미 내고 있는 할부를 넣으면 이번 달 회차만 적힌다', async () => {
    const { user } = renderScreen(<MonthlySpends />)
    await user.click(screen.getByText('매달 나가는 돈 · 할부'))
    await user.click(screen.getByText('추가하기'))
    await user.click(screen.getByText('카드 할부'))
    await user.type(screen.getByLabelText('이름'), '냉장고')
    await user.type(screen.getByLabelText('할부 전체 금액'), '900000')
    await user.selectOptions(screen.getByLabelText('이번 달이 몇 번째'), '2')
    await user.selectOptions(screen.getByLabelText('나가는 날'), '1')
    await user.click(screen.getByText('저장'))
    expect(state().confessions).toHaveLength(1)
    expect(state().confessions[0]).toMatchObject({
      amount: 300_000,
      note: '냉장고 할부 2/3',
      kind: 'variable',
      category: '기타',
      memberNo: 2,
      cardOwner: 2,
    })
  })

  it('이름을 보고 칸을 고르고, 직접 고른 칸은 바꾸지 않는다', async () => {
    const { user } = renderScreen(<MonthlySpends />)
    await user.click(screen.getByText('매달 나가는 돈 · 할부'))
    await user.click(screen.getByText('추가하기'))
    const name = screen.getByLabelText('이름')
    const cat = screen.getByLabelText('카테고리')
    expect(cat).toHaveValue('fixed:기타')
    await user.type(name, '넷플릭스')
    expect(cat).toHaveValue('fixed:구독')
    await user.clear(name)
    await user.type(name, '아이 보험')
    expect(cat).toHaveValue('fixed:보험')
    await user.selectOptions(cat, 'fixed:통신')
    await user.clear(name)
    await user.type(name, '넷플릭스')
    expect(cat).toHaveValue('fixed:통신')
  })

  it('다음 달부터로 넣으면 지금은 안 적히고, 고치기·지우기가 된다', async () => {
    const { user } = renderScreen(<MonthlySpends />)
    await user.click(screen.getByText('매달 나가는 돈 · 할부'))
    await user.click(screen.getByText('추가하기'))
    await user.type(screen.getByLabelText('이름'), '넷플릭스')
    await user.type(screen.getByLabelText('한 달 금액'), '17000')
    await user.selectOptions(screen.getByLabelText('나가는 날'), '1')
    await user.click(screen.getByText('다음 달부터'))
    await user.click(screen.getByText('저장'))
    expect(state().confessions).toHaveLength(0)
    expect(state().profile.monthlySpends).toHaveLength(1)

    await user.click(screen.getByLabelText('넷플릭스 고치기'))
    await user.click(screen.getByText('지우기'))
    await user.click(screen.getByText('정말 지울까요?'))
    expect(state().profile.monthlySpends).toHaveLength(0)
  })
})
