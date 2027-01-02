import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/** 보안 설정(public/_headers)이 페이지 안에 바로 적은 코드를 막는다 — 원팀 탭이 그래서 안 눌렸다 (2027-01-02) */
describe('따로 만든 페이지', () => {
  const pages = readdirSync('public', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.html'))

  it('코드를 페이지 안에 바로 적지 않는다', () => {
    expect(pages.length).toBeGreaterThan(3)
    const bad = pages.filter((f) => {
      const html = readFileSync(join('public', f), 'utf8')
      const inline = [...html.matchAll(/<script\b([^>]*)>/gi)].some(
        ([, attr]) => !/\bsrc=/.test(attr) && !/application\/(ld\+)?json/.test(attr),
      )
      return inline || /<[^>]+\son[a-z]+=["']/i.test(html)
    })
    expect(bad).toEqual([])
  })
})
