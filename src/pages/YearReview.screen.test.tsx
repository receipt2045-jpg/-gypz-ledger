import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import YearReview from './YearReview'
import { emptyAnswers, type Answers, type Room, type Shared } from '../lib/yearReview'

const ID = '11111111-1111-4111-8111-111111111111'
/** 서버 흉내 — supabase/year-review.sql 과 같은 규칙: 둘 다 끝나야 상대 답이 온다 */
const server = vi.hoisted(() => ({
  row: null as null | { a: Record<string, string[][]>; step: Record<string, number>; shared: Record<string, string> },
  down: false,
  signedIn: false,
}))
const shareText = vi.hoisted(() => vi.fn(async (_: { url?: string }) => 'shared' as const))
vi.mock('../lib/native', async (orig) => ({ ...(await orig<object>()), shareText }))
vi.mock('../lib/yearReviewImage', () => ({ drawYearReview: vi.fn(), saveYearReview: vi.fn(async () => 'saved') }))
vi.mock('../lib/yearReviewDb', () => {
  const view = (me: string) => {
    const r = server.row
    if (!r) return null
    const them = me === 'w' ? 'h' : 'w'
    return {
      mine: r.a[me], myStep: r.step[me], theirStep: r.step[them],
      theirs: r.step.w === 4 && r.step.h === 4 ? r.a[them] : null, shared: { ...r.shared },
    }
  }
  return {
    getReview: async (r: Room) => (server.down ? 'failed' : view(r.me)),
    saveAnswers: async (r: Room, a: Answers, step: number) => {
      if (server.down) return null
      server.row ??= { a: { w: emptyAnswers(), h: emptyAnswers() }, step: { w: 0, h: 0 }, shared: {} }
      server.row.a[r.me] = a
      server.row.step[r.me] = Math.max(server.row.step[r.me], step)
      return view(r.me)
    },
    saveShared: async (r: Room, p: Shared) => {
      Object.assign(server.row!.shared, p)
      return view(r.me)
    },
    deleteReview: async () => ((server.row = null), true),
    isSignedIn: async () => server.signedIn,
    keepReview: async () => true,
    keptReviews: async () => [],
  }
})

const open = (path = '/year-review') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <YearReview />
    </MemoryRouter>,
  )
const click = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name }))

beforeEach(() => {
  localStorage.clear()
  Object.assign(server, { row: null, down: false, signedIn: false })
})

describe('부부 연말회고 화면', () => {
  it('아내가 시작해 링크를 보내고, 질문 4개를 적으면 남편을 기다린다 — 남편 답은 안 보인다', async () => {
    open()
    expect(await screen.findByRole('button', { name: '아내인지 남편인지 골라 주세요' })).toBeDisabled()
    await click('아내예요')
    await click('남편에게 링크 보내기')
    expect(shareText.mock.calls[0][0].url).toMatch(/\/year-review#\/year-review\?r=[0-9a-f-]{36}&me=h$/)
    await userEvent.type(await screen.findByLabelText('올해 제일 좋았던 순간 1'), '제주 여행')
    await click('다음')
    expect(await screen.findByText('남편이 올해 잘한 일')).toBeInTheDocument()
    await click('육아')
    await click('다음')
    await screen.findByText('내년에도 계속할 것')
    await click('다음') // 비워도 넘어간다
    await screen.findByText('내년엔 그만할 것')
    server.row!.a.h = [['비밀 답', '', ''], ['', '', ''], ['', '', ''], ['', '', '']]
    server.row!.step.h = 1
    await click('다 적었어요')
    expect(await screen.findByText('남편이 적고 있어요')).toBeInTheDocument()
    expect(screen.queryByText('비밀 답')).toBeNull()
    expect(server.row!.a.w[1][0]).toBe('육아')
  })

  it('남편이 링크로 들어와 마지막에 끝내면 바로 같이 보고, 같이 적고, 결과까지 간다', async () => {
    server.row = {
      a: { w: [['제주 여행', '', ''], ['가계부 쓰기', '', ''], ['', '', ''], ['안 보는 구독', '', '']], h: emptyAnswers() },
      step: { w: 4, h: 0 },
      shared: {},
    }
    open(`/year-review?r=${ID}&me=h`)
    expect(await screen.findByText(/아내가 연말회고를/)).toBeInTheDocument()
    await click('적기 시작하기')
    for (const t of ['올해 제일 좋았던 순간', '아내가 올해 잘한 일', '내년에도 계속할 것']) {
      await screen.findByText(t)
      await click('다음')
    }
    await screen.findByText('내년엔 그만할 것')
    await click('안 보는 구독')
    await click('다 적었어요')
    expect(await screen.findByText('제주 여행')).toBeInTheDocument()
    expect(screen.getByText('남편이 잘한 일')).toBeInTheDocument()
    await click('목표에 넣기')
    expect(await screen.findByText('2027년 목표에 넣었어요')).toBeInTheDocument()
    await click('다음')
    await userEvent.type(await screen.findByLabelText('모은 돈'), '1,200만원')
    await click('다음')
    expect(await screen.findByLabelText('목표 2')).toHaveValue('안 보는 구독 그만하기')
    await click('목표 2 누가 할지: 같이')
    await click('결과 보기')
    const img = await screen.findByRole('img', { name: /우리 부부 2026 결산/ })
    expect(img).toHaveAccessibleName(/모은 돈: ○○원.*안 보는 구독 그만하기\(아내\)/)
    await userEvent.click(screen.getByLabelText('금액 가리기'))
    expect(img).toHaveAccessibleName(/모은 돈: 1,200만원/)
    expect(server.row!.shared).toMatchObject({ win0: '1,200만원', goal1: '안 보는 구독 그만하기', who1: 'w' })
  })

  it('보낸 사람이 자기 링크를 눌러도 배우자로 바뀌지 않는다', async () => {
    localStorage.setItem('moabuli.yearReview.room', JSON.stringify({ id: ID, me: 'w' }))
    open(`/year-review?r=${ID}&me=h`)
    expect(await screen.findByText(/남편이 연말회고를/)).toBeInTheDocument()
  })

  it('저장이 안 되면 적던 글을 남기고 알려 준다', async () => {
    open(`/year-review?r=${ID}&me=h`)
    await click('적기 시작하기')
    await userEvent.type(await screen.findByLabelText('올해 제일 좋았던 순간 1'), '이사')
    server.down = true
    await click('다음')
    expect(await screen.findByText(/저장하지 못했어요/)).toBeInTheDocument()
    expect(screen.getByLabelText('올해 제일 좋았던 순간 1')).toHaveValue('이사')
    expect(localStorage.getItem('moabuli.yearReview.draft')).toContain('이사')
  })

  it('로그인 안 했으면 로그인으로 보내고, 돌아오면 저절로 보관한다', async () => {
    const done = { a: { w: emptyAnswers(), h: emptyAnswers() }, step: { w: 4, h: 4 }, shared: { goal0: '여행' } }
    server.row = done
    const first = open(`/year-review?r=${ID}&me=w`)
    await click(/로그인하고 보관하기/)
    await waitFor(() => expect(localStorage.getItem('moabuli.returnTo')).toBe('/year-review'))
    first.unmount()
    server.signedIn = true
    open()
    expect(await screen.findByText('보관했어요')).toBeInTheDocument()
  })
})
