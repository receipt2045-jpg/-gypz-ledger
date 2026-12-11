import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import AdminFunnel from './AdminFunnel'
import { renderScreen } from '../test/renderScreen'
import { logStartStep, type FunnelWeek } from '../lib/startEvents'

const row = (week: string, o: Partial<FunnelWeek>): FunnelWeek => ({
  week,
  previews: 0,
  guest_starts: 0,
  guest_records: 0,
  guest_login_clicks: 0,
  signed_up: 0,
  made_household: 0,
  first_record: 0,
  first_budget: 0,
  first_asset: 0,
  back_after_week: 0,
  ...o,
})

const h = vi.hoisted(() => ({ rows: [] as FunnelWeek[], insert: vi.fn() }))
vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: async () => ({ data: h.rows, error: null }),
    from: () => ({ insert: (v: unknown) => (h.insert(v), Promise.resolve({ error: null })) }),
  },
}))

describe('처음 쓰는 사람 흐름 (2026-12-12)', () => {
  it('8주를 합쳐 가입한 사람 중 몇 %가 어디까지 왔는지 보여 준다', async () => {
    h.rows = [
      row('2026-12-07', { signed_up: 10, made_household: 8, first_record: 5, first_budget: 2, first_asset: 1 }),
      row('2026-11-30', { signed_up: 10, made_household: 6, first_record: 3, first_budget: 2, first_asset: 1, back_after_week: 2 }),
    ]
    renderScreen(<AdminFunnel />)
    expect(await screen.findByText('첫 소비 기록')).toBeInTheDocument()
    // 가입 20명 중 첫 기록 8명 = 40%
    const rec = screen.getByText('첫 소비 기록').parentElement!
    expect(rec.textContent).toContain('8 · 40%')
    expect(screen.getByText('12/07~')).toBeInTheDocument()
  })

  it('개발 서버·테스트에서는 로그인 전 단계를 보내지 않는다', () => {
    logStartStep('preview')
    expect(h.insert).not.toHaveBeenCalled()
  })
})
