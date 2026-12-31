import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { cell, glue, neat, tie } from './lineBreak'

const J = '\u2060'
const N = '\u00a0'
/** 넣은 글자를 걷어 내면 원고 그대로여야 한다 */
const plain = (s: string) => s.replace(/\u2060/g, '').replace(/\s+/g, ' ')

describe('칼럼 줄바꿈 (2026-12-31 결영: "다른 칼럼 본문 줄바꿈도 검토해줘")', () => {
  it('붙여 쓴 말은 기호 옆에서 끊기지 않는다', () => {
    expect(glue('5.33%까지')).toBe(`5.33%${J}까지`)
    expect(glue('전용 59㎡가')).toBe(`전용 59${J}㎡${J}가`)
    expect(glue('90조~110조')).toBe(`90조${J}~${J}110조`)
    expect(glue('‘중립’으로')).toBe(`‘중립’${J}으로`)
  })
  it('가운뎃점은 뒤에서만 끊긴다', () => {
    expect(glue('시황·경제')).toBe(`시황${J}·경제`)
  })
  it('문단 끝 짧은 말은 앞말과 같이 내려간다', () => {
    expect(tie(['만들 거라고 봅니다.'])).toEqual([`만들 거라고${N}봅니다.`])
    expect(tie(['그렇게 할 수 있어요.'])).toEqual([`그렇게 할${N}수${N}있어요.`])
  })
  it('굵은 글씨 경계를 넘어도 묶고, 조각 길이는 그대로다', () => {
    const s = ['저희는 ', '미리 정해 두는', '  편이에요', '.']
    const out = tie(s)
    expect(out.map((x) => x.length)).toEqual(s.map((x) => x.length))
    expect(out[2]).toBe(`${N}${J}편이에요`)
  })
  it('숫자와 단위는 붙어 다닌다', () => {
    expect(tie(['매달 100만 원씩 모아서 집을 샀거든요, 저희는요.'])[0]).toContain(`100만${N}원씩`)
  })
  it('표 칸은 숫자와 단위만 묶고 원고 줄바꿈은 남긴다', () => {
    expect(cell('7,500만 원\n전용 82㎡ 기준')).toBe(`7,500만${N}원\n전용 82${J}㎡ 기준`)
  })
  it('모든 칼럼에서 원고 글자가 안 바뀌고, 상자 내용이 두 번 나오지 않는다', () => {
    for (const f of readdirSync('public/columns').filter((x) => x.endsWith('.json'))) {
      const { blocks } = JSON.parse(readFileSync(`public/columns/${f}`, 'utf8')) as {
        blocks: { t: string; s?: string[]; lines?: string[] }[]
      }
      for (const b of blocks) {
        if (b.s) expect(plain(tie(b.s).map(glue).join(''))).toBe(plain(b.s.join('')))
        for (const l of b.lines ?? []) expect(plain(neat(l))).toBe(plain(l))
        const [first, ...rest] = (b.lines ?? []).map((l) => l.replace(/\s/g, ''))
        if (rest.length > 1) expect(first, f).not.toBe(rest.join(''))
      }
    }
  })
})
