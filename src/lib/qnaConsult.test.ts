import { describe, expect, it, vi } from 'vitest'

vi.mock('./supabase', () => ({ supabase: {} }))
const { safeConsultDetails } = await import('./qna')

describe('상담 신청 추가 정보 — 모양을 믿지 않는다 (보안 점검 13번, 2026-12-08)', () => {
  it('객체가 아니면 없는 것으로', () => {
    expect(safeConsultDetails(null)).toBeNull()
    expect(safeConsultDetails('str')).toBeNull()
    expect(safeConsultDetails([1, 2])).toBeNull()
  })

  it('빈 객체·이상한 값도 화면이 멈추지 않는 모양으로 고친다', () => {
    const d = safeConsultDetails({ level: { a: 1 }, kinds: '매매', cash: 'abc' })!
    expect(d.kinds).toEqual(['매매'])
    expect(typeof d.level).toBe('string')
    expect(d.cash).toBe(0)
    expect(d.homeNow).toBe('')
  })
})
