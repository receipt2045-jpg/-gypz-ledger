import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import AutoLogSettings from './AutoLogSettings'
import { renderScreen, seedStore } from '../test/renderScreen'
import { useLedgerStore } from '../lib/store'

vi.mock('../lib/autoLog', async (orig) => ({
  ...(await orig<typeof import('../lib/autoLog')>()),
  fetchAutoLogKey: vi.fn(async () => ({ has: false })),
  issueAutoLogKey: vi.fn(async () => `moa_${'a'.repeat(48)}`),
}))

describe('설정 → 결제 알림 자동 기록 (2026-12-19)', () => {
  it('주소를 만들면 키가 든 주소 하나만 보여 준다 — 단축어에 붙여 넣기만 하면 되게', async () => {
    seedStore({ memberNo: 2 })
    useLedgerStore.setState({ householdId: 'h1' })
    const { user } = renderScreen(<AutoLogSettings />)
    await user.click(await screen.findByRole('button', { name: /내 전용 주소 만들기/ }))
    expect(
      await screen.findByText(`https://moabuli.com/api/auto-log/moa_${'a'.repeat(48)}`),
    ).toBeInTheDocument()
    // 주소를 만들면 연결하는 법이 바로 펼쳐진다
    expect(screen.getByText(/새로운 빈 자동화/)).toBeInTheDocument()
    expect(screen.queryByText(/Bearer/)).not.toBeInTheDocument()
  })
})
