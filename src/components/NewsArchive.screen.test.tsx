import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

const fetchPosts = vi.hoisted(() => vi.fn())
vi.mock('../lib/posts', async (orig) => ({
  ...(await orig<typeof import('../lib/posts')>()),
  fetchPosts,
  fetchNewsMeta: () => Promise.resolve({}),
}))
import NewsArchive from './NewsArchive'

describe('오늘의 경제 지난 글 — 못 불러왔을 때 (2027-01-02 점검)', () => {
  it("글이 없다고 하지 않고, '다시 불러오기'로 다시 받는다", async () => {
    fetchPosts.mockRejectedValueOnce(new Error('끊김')).mockResolvedValue([])
    render(
      <MemoryRouter>
        <NewsArchive basePath="/news" />
      </MemoryRouter>,
    )
    expect(await screen.findByText(/글을 불러오지 못했어요/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '다시 불러오기' }))
    expect(await screen.findByText(/아직.*없어요|없어요/)).toBeInTheDocument()
    expect(screen.queryByText(/불러오지 못했어요/)).toBeNull()
    expect(fetchPosts).toHaveBeenCalledTimes(2)
  })
})
