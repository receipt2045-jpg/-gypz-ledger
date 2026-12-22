import { describe, expect, it } from 'vitest'
import { autoLogPush } from './autoLogPush.ts'
import { parseAutoLog } from './autoLogParse.ts'

describe('자동 기록 알림 (2026-12-23)', () => {
  it('가게·금액·결제 수단을 담고, 누르면 그 기록으로 간다', () => {
    expect(autoLogPush({ amount: 9000, merchant: '다이소', pay: '신한카드' }, 'abc')).toEqual({
      title: '다이소 9,000원 적었어요',
      body: '신한카드 · 누르면 고치거나 되돌릴 수 있어요',
      path: '/?auto=abc',
    })
  })

  it('가게를 못 읽었거나 결제 수단과 같으면 한 번만 적는다', () => {
    expect(autoLogPush({ amount: 9000, merchant: '', pay: '' }, 'abc')).toMatchObject({
      title: '9,000원 적었어요',
      body: '누르면 고치거나 되돌릴 수 있어요',
    })
    expect(
      autoLogPush({ amount: 51500, merchant: '네이버페이', pay: '네이버페이' }, 'abc').body,
    ).toBe('누르면 고치거나 되돌릴 수 있어요')
  })

  it('이 알림이 폰 자동화로 다시 들어와도 결제로 읽지 않는다', () => {
    const m = autoLogPush({ amount: 9000, merchant: '다이소', pay: '신한카드' }, 'abc')
    expect(parseAutoLog(`${m.title}\n${m.body}`)).toEqual({ ok: false, reason: 'not_payment' })
  })
})
