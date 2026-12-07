import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { thumbOf } from './thumbs'

const conf = JSON.parse(
  readFileSync(join(process.cwd(), 'scripts/columns/thumb-photos.json'), 'utf-8'),
) as { shares: Record<string, { lines: string[]; key?: string }>; keys: Record<string, string> }

describe('사진 썸네일 (2026-12-08 결영: 사진 + 부크크체 제목 가운데)', () => {
  it('thumb-photos.json에 적은 자료만 썸네일을 쓰고, 그림 파일이 있다', () => {
    for (const slug of Object.keys(conf.shares)) {
      expect(thumbOf(slug)).toBe(`/thumbs/${slug}.jpg?v=1`)
      expect(existsSync(join(process.cwd(), 'public/thumbs', `${slug}.jpg`))).toBe(true)
    }
    expect(thumbOf('column-1646')).toMatch(/^\/thumbs\/column-1646\.jpg/)
    expect(thumbOf('money-anything')).toBeNull()
  })

  it('핑크로 칠할 단어는 표지 글씨 안에 그대로 있다', () => {
    for (const s of Object.values(conf.shares))
      if (s.key) expect(s.lines.some((l) => l.includes(s.key!))).toBe(true)
  })
})
