import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import Share from './Share'
import ShareMore from '../components/ShareMore'
import { allSharesByDate, otherShares, shareDay, shareFormat, sharesByDate } from '../lib/shares'
import { shareOfPath } from '../lib/shareViews'
import { COUPANG_DISCLOSURE, picksFor } from '../lib/shareOffers'

// 금테크 맨 끝 '다른 자료' 첫 칸 — 새 자료가 올라와도 테스트가 안 깨지게 (11-19)
// 같은 분류(재테크)가 먼저라, 다른 분류 새 자료(11-21 육아 치약)가 올라와도 여기 안 걸린다
const NEWEST = otherShares('/gold')[0]

function open(path: string) {
  const user = userEvent.setup()
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/share" element={<Share />} />
        <Route path="/gold" element={<ShareMore />} />
        <Route path="/cofix" element={<ShareMore />} />
        <Route path="/moraxella" element={<ShareMore />} />
        <Route path="/consult" element={<p>상담 신청 화면</p>} />
        <Route path="/leave" element={<p>육아휴직 화면</p>} />
        <Route path="/gift-guide" element={<p>증여 신고 화면</p>} />
        <Route path={NEWEST.path} element={<p>최근 자료 화면</p>} />
      </Routes>
    </MemoryRouter>,
  )
  return { user }
}

describe('자료 나눔 목록 · 다른 자료 (2026-10-24)', () => {
  it('메뉴에서 종류를 고르고, 분류 칩으로 거른다', async () => {
    const { user } = open('/share')
    expect(screen.getByText('모아불리 MONEY NOTE')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '계산기' }))
    expect(screen.getByRole('heading', { name: /^계산기 \d+개$/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^육아\s*\d+$/ }))
    expect(screen.getAllByText('육아휴직하면 매달 얼마 남을까').length).toBeGreaterThan(0)
    expect(screen.queryByText('같은 100만 원어치인데', { exact: false })).not.toBeInTheDocument()
  })

  it('금테크 맨 끝: 금테크는 빼고 다른 자료로 넘어간다', async () => {
    const { user } = open('/gold')
    expect(screen.getByText('이런 자료도 있어요')).toBeInTheDocument()
    expect(screen.queryByText('금 처음 산다면, 수수료부터 보세요')).not.toBeInTheDocument()
    await user.click(screen.getAllByText(NEWEST.title)[0])
    expect(screen.getByText('최근 자료 화면')).toBeInTheDocument()
  })
})

describe('자료 나눔 분류 (2026-11-21)', () => {
  it('분류 칩에 개수가 붙고, 주소(?c=)로 그 분류만 열린다', () => {
    open('/share?c=%EC%9C%A1%EC%95%84')
    expect(screen.getByRole('heading', { name: /^육아 자료 \d+개$/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^육아\s*\d+$/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    // 다른 분류 자료는 안 보인다
    expect(screen.queryByText('코픽스 오르면, 우리집 이자는 얼마 더?')).not.toBeInTheDocument()
    // 분류를 고르면 '새로 올라온 자료'는 빼고 그 분류 목록만
    expect(screen.queryByRole('heading', { name: '새로 올라온 자료' })).not.toBeInTheDocument()
  })

  it('종류: 머니툰은 /money, 집밥은 집밥, 코픽스는 계산기, 세제 비교는 비교·정리', () => {
    const fmt = Object.fromEntries(allSharesByDate().map((s) => [s.slug, shareFormat(s)]))
    expect(fmt['money-jaechohwan']).toBe('머니툰')
    expect(fmt.meals).toBe('집밥')
    expect(fmt.cofix).toBe('계산기')
    expect(fmt.moraxella).toBe('비교·정리')
  })

  it('쿠팡·설문은 짠테크, 재건축 정리표는 내집마련', () => {
    const cats = Object.fromEntries(allSharesByDate().map((s) => [s.slug, s.category]))
    expect(cats.coupang).toBe('짠테크')
    expect(cats.survey).toBe('짠테크')
    expect(cats['money-jaechohwan']).toBe('내집마련')
  })
})

describe('어피티식 첫 화면 · 수익 칸 (2026-11-30)', () => {
  it('첫 화면: 대표 자료 · 원팀프로젝트 · 종류별 칸 · 광고 자리', () => {
    open('/share')
    expect(screen.getByRole('region', { name: '대표 자료' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: '원팀프로젝트' })).toBeInTheDocument()
    for (const t of ['계산기', '비교·정리', '머니툰', '집밥'])
      expect(screen.getByRole('heading', { name: t })).toBeInTheDocument()
    expect(screen.getByRole('complementary', { name: '광고' })).toBeInTheDocument()
    // 2026-12-02 광고·협업 문의는 메일로 — 주소를 글자로도 보여 준다
    expect(
      screen.getByRole('link', { name: /광고·협업 문의 · receipt2045@naver.com/ }),
    ).toHaveAttribute('href', expect.stringMatching(/^mailto:receipt2045@naver.com/))
  })

  it('요일까지 쓴 날짜', () => {
    expect(shareDay('2026-11-30')).toBe('11월 30일 (월)')
  })

  it('내집마련 글 끝엔 1:1 상담, 누르면 신청서로', async () => {
    const { user } = open('/cofix')
    await user.click(screen.getByRole('button', { name: /상담 신청하기/ }))
    expect(screen.getByText('상담 신청 화면')).toBeInTheDocument()
  })

  it('짠테크 글 끝엔 그 글에서 고른 쿠팡 상품과 대가성 문구', () => {
    open('/moraxella')
    expect(screen.getByText('이 글에서 고른 것, 한 번에')).toBeInTheDocument()
    expect(screen.getByText(COUPANG_DISCLOSURE, { exact: false })).toBeInTheDocument()
    const first = screen.getAllByRole('link', { name: /쿠팡에서 보기/ })[0]
    expect(first).toHaveAttribute('rel', expect.stringContaining('sponsored'))
    expect(picksFor(sharesByDate().find((s) => s.slug === 'moraxella'))[0].from).toBe('moraxella')
  })

  it('재테크 글 끝엔 따로 안 붙인다 (아래 원팀 카드가 있다)', () => {
    open('/gold')
    expect(screen.queryByRole('region', { name: '1:1 상담' })).not.toBeInTheDocument()
    expect(screen.queryByText(COUPANG_DISCLOSURE, { exact: false })).not.toBeInTheDocument()
  })
})

describe('머니그랩 자료 숨김 (2026-11-30)', () => {
  it('목록에선 빠지고, 주소로는 그대로 찾는다', () => {
    const shown = sharesByDate().map((s) => s.slug)
    expect(shown).not.toContain('cofix')
    expect(shown).not.toContain('money-jaechohwan')
    // 결영이네 툰 자료(kicker 있음)는 그대로
    expect(shown).toContain('money-joriwon-bohum')
    expect(shareOfPath('/cofix')?.slug).toBe('cofix')
    expect(otherShares('/gold').map((s) => s.slug)).not.toContain('cofix')
  })
})
