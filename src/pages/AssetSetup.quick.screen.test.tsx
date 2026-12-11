import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import AssetSetup from './AssetSetup'
import { seedStore } from '../test/renderScreen'
import { useLedgerStore } from '../lib/store'

function open() {
  const user = userEvent.setup()
  render(
    <MemoryRouter initialEntries={['/asset-setup']}>
      <Routes>
        <Route path="/asset-setup" element={<AssetSetup />} />
        <Route path="/assets" element={<p>자산 탭</p>} />
      </Routes>
    </MemoryRouter>,
  )
  return user
}

describe('처음 자산은 대략 총액부터 (2026-12-12)', () => {
  it('세 칸만 적으면 순자산이 보이고, 저장하면 공동 자산 세 줄', async () => {
    seedStore({ memberNo: 1 })
    const user = open()
    await user.type(screen.getByLabelText('통장·예적금·주식 합계'), '3000')
    await user.type(screen.getByLabelText('집·전세보증금'), '20000')
    await user.type(screen.getByLabelText('대출 합계'), '12000')
    await user.click(screen.getByText('우리집 돈,', { exact: false }))
    expect(screen.getByText('우리집 순자산').nextSibling?.textContent).toBe('1억 1,000만원')
    await user.click(screen.getByRole('button', { name: '이대로 저장' }))

    const sn = useLedgerStore.getState().snapshots.at(-1)!
    expect(sn.items.map((it) => [it.kind, it.group, it.amount, it.owner])).toEqual([
      ['asset', 'cash', 30_000_000, '공동'],
      ['asset', 'realestate', 200_000_000, '공동'],
      ['debt', 'cash', 120_000_000, '공동'],
    ])
    expect(screen.getByText('자산 탭')).toBeInTheDocument()
  })

  it('통장별로 나눠 적겠다고 하면 예전 화면', async () => {
    seedStore({ memberNo: 1 })
    const user = open()
    await user.click(screen.getByRole('button', { name: '통장별로 나눠 적을게요' }))
    expect(screen.getByText('어떤 통장에 얼마 있는지 확인해 봐요')).toBeInTheDocument()
  })

  it('자산을 적은 적 있는 집은 예전 화면', () => {
    seedStore({
      memberNo: 1,
      snapshots: [
        {
          ym: '2020-01',
          items: [
            { id: 'a', kind: 'asset', group: 'cash', name: '통장', amount: 1, owner: '공동' },
          ],
        },
      ],
    })
    open()
    expect(screen.queryByText('우리집 순자산')).not.toBeInTheDocument()
  })
})
