import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { clearDraft, readDraft, saveDraft, watchDrafts } from './formDraft'
import { useLedgerStore } from './store'

const as = (s: Partial<ReturnType<typeof useLedgerStore.getState>>) =>
  useLedgerStore.setState({ householdId: null, memberNo: 1, sample: false, guest: false, ...s })
const ok = (v: Record<string, unknown>) => typeof v.text === 'string'
const read = () => readDraft<{ text: string }>('t', ok)?.text ?? null

let stop = () => {}
beforeEach(() => {
  as({ householdId: 'h1' })
  stop = watchDrafts()
})
afterEach(() => {
  stop()
  as({})
})

describe('적다 만 내용 잠깐 두기 (2027-01-02 점검)', () => {
  it('같은 사람이면 다시 읽히고, 지우면 없다', () => {
    saveDraft('t', { text: '점심 9천원' })
    expect(read()).toBe('점심 9천원')
    clearDraft('t')
    expect(read()).toBeNull()
  })

  it.each([
    ['다른 가계부', { householdId: 'h2' }],
    ['같은 가계부의 배우자', { householdId: 'h1', memberNo: 2 as const }],
    ['예시 가계부', { sample: true }],
    ['로그인 없이 쓰기', { guest: true }],
    ['로그아웃', {}],
  ])('%s로 바뀌면 지워진다', (_, next) => {
    saveDraft('t', { text: '비밀' })
    as(next)
    expect(sessionStorage.getItem('moabuli.draft.t')).toBeNull()
    as({ householdId: 'h1' })
    expect(read()).toBeNull()
  })

  it('지켜보는 게 없었어도 남의 것은 읽지 않는다', () => {
    stop()
    saveDraft('t', { text: '비밀' })
    as({ householdId: 'h2' })
    expect(read()).toBeNull()
  })

  it('모양이 안 맞거나 깨졌거나 옛 판이면 버린다', () => {
    for (const raw of [
      '{깨짐',
      JSON.stringify({ v: 1, owner: 'house:h1:1', data: { text: 3 } }),
      JSON.stringify({ v: 0, owner: 'house:h1:1', data: { text: '옛것' } }),
    ]) {
      sessionStorage.setItem('moabuli.draft.t', raw)
      expect(read()).toBeNull()
      expect(sessionStorage.getItem('moabuli.draft.t')).toBeNull()
    }
  })
})
