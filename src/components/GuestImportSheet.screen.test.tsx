import { afterEach, describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import GuestImportSheet from './GuestImportSheet'
import { renderScreen, seedStore } from '../test/renderScreen'
import { useLedgerStore } from '../lib/store'
import { readGuestData, saveGuestData } from '../lib/guest'
import { rememberGuest, startMode } from '../lib/preview'

const guestData = () => {
  useLedgerStore.getState().loadGuest()
  useLedgerStore.getState().addConfession({ category: '식비', kind: 'variable', amount: 7_000 })
  const data = useLedgerStore.getState().exportData()
  useLedgerStore.getState().clear()
  return data
}

describe('로그인 전 기록 옮기기 (2026-12-12)', () => {
  afterEach(() => {
    localStorage.clear()
    useLedgerStore.getState().clear()
  })

  it('옮기면 우리집 기록에 더해지고(내가 2번이면 2번으로), 이 기기에 적어 둔 건 지운다', async () => {
    saveGuestData(guestData())
    rememberGuest(true)
    seedStore({ memberNo: 2 })
    const { user } = renderScreen(<GuestImportSheet />)
    expect(screen.getByText(/로그인 전에 적은 기록이/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '옮기기' }))
    const moved = useLedgerStore.getState().confessions
    expect(moved.map((c) => [c.amount, c.memberNo])).toEqual([[7_000, 2]])
    expect(screen.getByText('우리집 가계부에 옮겼어요')).toBeInTheDocument()
    expect(readGuestData()).toBeNull()
    expect(startMode()).not.toBe('guest')
  })

  it('옮기지 않으면 우리집 기록은 그대로', async () => {
    saveGuestData(guestData())
    seedStore({ memberNo: 1 })
    const { user } = renderScreen(<GuestImportSheet />)
    await user.click(screen.getByRole('button', { name: '옮기지 않고 지우기' }))
    expect(useLedgerStore.getState().confessions).toEqual([])
    expect(readGuestData()).toBeNull()
  })

  it('적어 둔 게 없으면 묻지 않는다', () => {
    seedStore({ memberNo: 1 })
    renderScreen(<GuestImportSheet />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
