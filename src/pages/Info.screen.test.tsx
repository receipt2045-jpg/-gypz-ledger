import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import Info from './Info'

// 글은 DB에서 온다 — 테스트에서는 네트워크 대신 정해 둔 글로
vi.mock('../lib/posts', async (orig) => ({
  ...(await orig<typeof import('../lib/posts')>()),
  amIAdmin: vi.fn().mockResolvedValue(false),
  fetchNewsMeta: vi.fn().mockResolvedValue({}),
  fetchPosts: vi.fn().mockResolvedValue([
    {
      id: 'n1',
      kind: 'news',
      title: '오늘의 경제 뉴스',
      body: [
        '🔰 오늘 딱 하나만 읽는다면',
        '부동산 1번 뉴스, 전세 매물이 말라요.',
        '',
        '■ 주식',
        '1. 나스닥 사상 최고치',
        '→ 美 장기금리 최고',
        'https://n.news.naver.com/a/1',
        '',
        '■ 부동산',
        '1. 매물 고갈된 전세 시장',
        '→ 전세 매물 실종',
        'https://n.news.naver.com/a/2',
      ].join('\n'),
      postDate: '2026-10-06',
      createdAt: '2026-10-06T00:00:00Z',
    },
    {
      id: 'p1',
      kind: 'market',
      title: '미국 증시 마감 정리',
      body: [
        '🔰 한 줄 정리',
        '미국 주식이 거의 제자리에서 조금 올랐어요.',
        'https://n.news.naver.com/a/1',
      ].join('\n'),
      postDate: '2026-10-02',
      createdAt: '2026-10-02T00:00:00Z',
    },
  ]),
}))

describe('돈 공부 탭 — 자료 나눔 · 오늘의 경제 · 계산기 · 원팀프로젝트', () => {
  const renderInfo = () =>
    render(
      <MemoryRouter initialEntries={['/info']}>
        <Routes>
          <Route path="/info" element={<Info />} />
          <Route path="/leave" element={<p>계산기 화면</p>} />
          <Route path="/calc/retire" element={<p>노후 화면</p>} />
          <Route path="/info/archive" element={<p>지난 글 화면</p>} />
          <Route path="/story" element={<p>이야기 화면</p>} />
          <Route path="/info/:id" element={<p>글 화면</p>} />
        </Routes>
      </MemoryRouter>,
    )

  it('오늘의 경제 → 자료 나눔 → 칼럼 → 계산기 → 원팀프로젝트, 광고 자리는 띠·네모 두 곳 (2026-12-01)', async () => {
    renderInfo()
    await screen.findByText('전세 매물이 말라요.')
    const names = screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'))
    expect(names).toEqual(['오늘의 경제', '자료 나눔', '칼럼', '계산기'])
    // 띠(위) · 네모(PC) · 띠(폰, 계산기와 원팀 사이) — jsdom은 숨김 클래스를 몰라 셋 다 센다
    expect(screen.getAllByRole('complementary', { name: '광고' })).toHaveLength(3)
    // 원팀프로젝트는 맨 아래 작은 띠
    const band = screen.getByRole('button', { name: /원팀프로젝트/ })
    const calc = screen.getByRole('region', { name: '계산기' })
    expect(calc.compareDocumentPosition(band) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByText('🍼 육아휴직 계산기가 나왔어요')).not.toBeInTheDocument()
    expect(screen.queryByText(/보내주신 의견/)).not.toBeInTheDocument()
  })

  it('원팀프로젝트 띠를 누르면 5기 부부 이야기로', () => {
    renderInfo()
    fireEvent.click(screen.getByRole('button', { name: /원팀프로젝트/ }))
    expect(screen.getByText('이야기 화면')).toBeInTheDocument()
  })

  it('계산기 칸에서도 육아휴직 계산기로 간다', () => {
    renderInfo()
    fireEvent.click(screen.getByRole('button', { name: /휴직 중 월 수령액/ }))
    expect(screen.getByText('계산기 화면')).toBeInTheDocument()
  })

  it('오늘의 경제 — 그날 마지막 글이 큰 칸(추천 기사 문장), 누르면 글 전체로', async () => {
    renderInfo()
    expect(await screen.findByText(/오늘의 경제 · 10월 6일/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /전세 매물이 말라요/ }))
    expect(screen.getByText('글 화면')).toBeInTheDocument()
  })

  it('지난 글 → 지난 글 화면, 글 올리기는 운영자만', async () => {
    renderInfo()
    await screen.findByText('전세 매물이 말라요.')
    expect(screen.queryByRole('button', { name: /글 올리기/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /지난 글/ }))
    expect(screen.getByText('지난 글 화면')).toBeInTheDocument()
  })

  it('자료 나눔 목록엔 칼럼이 섞이지 않고, 칼럼은 칼럼 칸에 3편', async () => {
    renderInfo()
    await screen.findByText('전세 매물이 말라요.')
    const share = screen.getByRole('region', { name: '자료 나눔' })
    expect(share.textContent).not.toMatch(/증안펀드 들어오면/)
    const col = screen.getByRole('region', { name: '칼럼' })
    expect(col.querySelectorAll('button[class*="w-full"]').length).toBe(3)
  })

  it('계산기 칸 — 노후 준비로 간다', () => {
    renderInfo()
    expect(screen.getByRole('button', { name: /집 살 때 드는 돈/ })).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: /노후 준비/ }))
    expect(screen.getByText('노후 화면')).toBeInTheDocument()
  })
})
