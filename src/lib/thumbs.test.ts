import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { thumbOf } from './thumbs'

const conf = JSON.parse(
  readFileSync(join(process.cwd(), 'scripts/columns/thumb-photos.json'), 'utf-8'),
) as {
  shares: Record<string, { lines: string[]; key?: string }>
  tags: Record<string, [string, string]>
}
const cols = JSON.parse(readFileSync(join(process.cwd(), 'src/lib/columns.json'), 'utf-8')) as { id: number }[]

describe('사진 썸네일 (2026-12-08 결영 확정: 사진 + 짧은 한 줄 + 파란 단어)', () => {
  it('thumb-photos.json에 적은 자료만 썸네일을 쓰고, 그림 파일이 있다', () => {
    for (const slug of Object.keys(conf.shares)) {
      expect(thumbOf(slug)?.startsWith(`/thumbs/${slug}.jpg?v=`)).toBe(true)
      expect(existsSync(join(process.cwd(), 'public/thumbs', `${slug}.jpg`))).toBe(true)
    }
    expect(thumbOf('column-1646')).toMatch(/^\/thumbs\/column-1646\.jpg/)
    expect(thumbOf('money-anything')).toBeNull()
  })

  it('파란색으로 칠할 단어는 썸네일 글씨 안에 그대로 있다', () => {
    for (const s of Object.values(conf.shares))
      if (s.key) expect(s.lines.some((l) => l.includes(s.key!))).toBe(true)
    for (const [text, key] of Object.values(conf.tags)) expect(text.includes(key)).toBe(true)
  })

  it('칼럼마다 썸네일 한 줄이 있고 짧다', () => {
    for (const c of cols) {
      const t = conf.tags[String(c.id)]
      expect(t, `${c.id} 썸네일 글씨(tags)가 없어요`).toBeTruthy()
      expect(t[0].length).toBeLessThanOrEqual(12)
    }
  })
})
