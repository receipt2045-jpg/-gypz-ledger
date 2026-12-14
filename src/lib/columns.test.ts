import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { COLUMNS, COLUMN_SHARES, type ColumnBody } from './columns'
import { SHARE_CATEGORIES, sharesByDate, shareFormat } from './shares'
import { dropLead, split } from '../pages/Column'

const TYPES = new Set(['h', 'p', 'list', 'sum', 'box', 'table', 'img', 'flow', 'link'])
const body = (id: number): ColumnBody =>
  JSON.parse(readFileSync(join(process.cwd(), 'public/columns', `${id}.json`), 'utf-8'))

describe('카페 칼럼 옮기기 (2026-12-01)', () => {
  it('카페에서 옮긴 칼럼(54편 + 새 글) — 목록 한 줄마다 본문 파일이 있고 모양이 맞다', () => {
    expect(COLUMNS.length).toBeGreaterThanOrEqual(56)
    for (const c of COLUMNS) {
      expect(c.title).toBeTruthy()
      expect(c.sub).toBeTruthy()
      expect(c.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(SHARE_CATEGORIES).toContain(c.category)
      expect(existsSync(join(process.cwd(), 'public/columns', `${c.id}.json`))).toBe(true)
      const b = body(c.id)
      expect(b.id).toBe(c.id)
      expect(b.blocks.length).toBeGreaterThan(0)
      for (const x of b.blocks) expect(TYPES.has(x.t)).toBe(true)
    }
  })

  it('인사말·렛츠고·해시태그는 본문에 없다', () => {
    for (const c of COLUMNS) {
      const text = JSON.stringify(body(c.id).blocks)
      expect(text).not.toMatch(/머니그랩\s*입니다|렛츠고|#신혼부부재테크/)
    }
  })

  it('머니그랩 글이어도 자료 나눔에 보인다 — 결영 "카페 자료는 보이게 해줘"', () => {
    expect(COLUMN_SHARES.every((s) => !s.by)).toBe(true)
    const shown = sharesByDate().filter((s) => shareFormat(s) === '칼럼')
    expect(shown.length).toBe(COLUMNS.length)
  })

  it('들어가는 말 · 소제목 칸 · 정리하면 상자로 나누고, 위 한 줄과 겹치는 첫 문단은 뺀다', () => {
    const b = body(1645)
    const { intro, sections, sum } = split(b.blocks)
    expect(sections.map((s) => s.title)[0]).toBe('증안펀드가 뭔가요?')
    expect(sum).toHaveLength(1)
    const meta = COLUMNS.find((c) => c.id === 1645)!
    const kept = dropLead(intro, meta.sub)
    expect(kept.length).toBeLessThan(intro.length)
    expect(JSON.stringify(kept)).not.toContain('증안펀드 이야기가 나오죠')
  })

  it('옛 글의 【 1 】 소제목도 같은 번호 칸이 된다', () => {
    const { sections } = split(body(1593).blocks)
    expect(sections[0].title).toBe('먼저 용어부터 풀고 갈게요')
    expect(sections.length).toBeGreaterThanOrEqual(4)
  })
})

describe('칼럼마다 다른 그림 (2026-12-01 결영: "매 칼럼마다 내용이 달랐으면")', () => {
  // 클라우드(크롬 없음)에서 올릴 땐 COLUMN_OG_LATER=1로 건너뛰고, GitHub(column-publish)이 그림을 만든 뒤 다시 확인한다
  it.skipIf(process.env.COLUMN_OG_LATER === '1')(
    '링크 미리보기·목록 썸네일 그림이 칼럼마다 있다 (2026-12-08 사진 썸네일)',
    () => {
      for (const c of COLUMNS) {
        expect(existsSync(join(process.cwd(), 'public/og/column', `${c.id}.jpg`))).toBe(true)
        expect(existsSync(join(process.cwd(), 'public/thumbs', `column-${c.id}.jpg`))).toBe(true)
      }
    },
  )
  it('표지 없는 칼럼은 제목 주제로 그림이 갈린다', async () => {
    const { columnEmoji } = await import('./columns')
    expect(
      columnEmoji({ title: '젠슨 황 사임, 엔비디아 주식 계속 들고 갈까요?', board: '주식' }),
    ).toBe('🤖')
    expect(columnEmoji({ title: '서울 토지거래허가제 1년 간의 성적표', board: '부동산' })).toBe(
      '📄',
    )
    expect(columnEmoji({ title: '주식 폭락하면 집값도 떨어질까?', board: '부동산' })).toBe('🏠')
  })
})

describe('빨간펜·형광펜 (2026-12-15 결영 "카페글처럼 볼드·하이라이트·빨간펜")', () => {
  it('칠할 글귀는 그 칸 본문에 그대로 있다 — 오타면 아무것도 안 칠해진다', () => {
    for (const c of COLUMNS) {
      for (const b of body(c.id).blocks) {
        if (b.t !== 'p' && b.t !== 'list' && b.t !== 'sum') continue
        const text = b.t === 'p' ? b.s.join('') : b.items.map((x) => x.join('')).join('\n')
        for (const p of [...(b.red ?? []), ...(b.hl ?? [])])
          expect(text, `${c.id}: ${p}`).toContain(p)
      }
    }
  })

  it('돈관리 시리즈는 굵게·빨간펜·형광펜이 다 들어 있다', () => {
    for (let id = 100003; id <= 100014; id++) {
      const bs = body(id).blocks
      expect(
        bs.some((b) => b.t === 'p' && b.s.length > 1),
        `${id} 굵게`,
      ).toBe(true)
      expect(
        bs.some((b) => (b.t === 'p' || b.t === 'list' || b.t === 'sum') && b.red?.length),
        `${id} 빨간펜`,
      ).toBe(true)
      expect(
        bs.some((b) => (b.t === 'p' || b.t === 'list' || b.t === 'sum') && b.hl?.length),
        `${id} 형광펜`,
      ).toBe(true)
    }
  })
})
