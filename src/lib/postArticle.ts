/**
 * '오늘의 경제' 글을 어피티식 읽는 화면으로 (2026-12-01 결영: "이것도 어피티 스타일로 가독성 좋게").
 *
 * 톡방 양식은 절 머리 이모지로 칸이 나뉜다 —
 *   🔰 한 줄 정리 / 오늘 딱 하나만 읽는다면  💌 왜?  💗 우리 부부 계좌는 어떻게?
 *   📖 오늘의 단어  📁 자세한 내용은 원문 참고  ■ 주식 / ■ 부동산(뉴스)
 * 원문(DB)은 그대로 두고, 그릴 때만 칸을 나눈다. 머리가 없는 옛 글·소식은 'text' 한 칸.
 */

export type SectionKind = 'lead' | 'pick' | 'why' | 'us' | 'word' | 'detail' | 'news' | 'text'

export interface PostSection {
  kind: SectionKind
  /** 머리 글자 (이모지 뗀 것). 머리 없는 칸은 '' */
  title: string
  lines: string[]
}

const HEAD = /^\s*(?:🔰|💌|💗|📖|📁|💡)️?\s*(.*)$/u
const NEWS_HEAD = /^\s*■\s*(.+)$/

function kindOf(title: string): SectionKind {
  if (/한\s*줄/.test(title)) return 'lead'
  if (/딱\s*하나/.test(title)) return 'pick'
  if (/^왜/.test(title)) return 'why'
  if (/계좌/.test(title)) return 'us'
  if (/단어|용어/.test(title)) return 'word'
  if (/원문|자세한/.test(title)) return 'detail'
  return 'text'
}

function trimEmpty(lines: string[]): string[] {
  let a = 0
  let b = lines.length
  while (a < b && !lines[a].trim()) a++
  while (b > a && !lines[b - 1].trim()) b--
  return lines.slice(a, b)
}

export function splitPost(body: string): PostSection[] {
  const out: PostSection[] = []
  let cur: PostSection = { kind: 'text', title: '', lines: [] }
  const push = () => {
    const lines = trimEmpty(cur.lines)
    if (cur.title || lines.length) out.push({ ...cur, lines })
  }
  for (const raw of body.replace(/\r\n/g, '\n').split('\n')) {
    const news = raw.match(NEWS_HEAD)
    const head = news ? null : raw.match(HEAD)
    if (news || head) {
      push()
      const title = (news ? news[1] : head![1]).trim()
      cur = { kind: news ? 'news' : kindOf(title), title, lines: [] }
      continue
    }
    cur.lines.push(raw)
  }
  push()
  return out
}

/** 빈 줄로 나뉜 문단들 — 카톡에서 끊어 쓴 줄은 한 문단으로 잇는다 */
export function paragraphs(lines: string[]): string[] {
  const out: string[] = []
  let buf: string[] = []
  for (const l of lines) {
    if (l.trim()) buf.push(l.trim())
    else if (buf.length) {
      out.push(buf.join(' '))
      buf = []
    }
  }
  if (buf.length) out.push(buf.join(' '))
  return out
}

/** "부동산 1번 뉴스, 올해 …" → { section: '부동산', no: 1, text: '올해 …' } */
export function parsePick(lines: string[]): {
  section: string | null
  no: number | null
  text: string
} {
  const joined = lines
    .map((l) => l.trim())
    .filter(Boolean)
    .join(' ')
  const m = joined.match(/^(\S+)\s*(\d+)\s*번\s*뉴스\s*[,.]?\s*(.*)$/)
  return m
    ? { section: m[1], no: Number(m[2]), text: m[3] }
    : { section: null, no: null, text: joined }
}

// ── 📁 원문 칸 — 숫자판 + 소제목 + 점 목록 ──

export interface Stat {
  name: string
  value: string | null
  /** "+6.21%" — 오르면 빨강, 내리면 파랑 */
  change: string | null
  note: string | null
}

export interface StatRow {
  /** "주요 종목" 처럼 줄 앞에 붙은 이름 */
  label: string | null
  items: Stat[]
}

export type DetailBlock =
  | { t: 'h3'; no: string; text: string }
  | { t: 'li'; label: string | null; text: string; subs: string[] }
  | { t: 'p'; text: string }

function parseStat(piece: string): Stat | null {
  const p = piece.trim()
  const ch = p.match(/^(.+?)\s*\(([+\-−]?[\d.,]+%)\)\s*(?:\((.+)\))?$/)
  if (ch) {
    const nv = ch[1].match(/^(.+?)\s+(\d[\d,.]*)$/)
    return {
      name: (nv ? nv[1] : ch[1]).trim(),
      value: nv ? nv[2] : null,
      change: ch[2].replace('−', '-'),
      note: ch[3] ?? null,
    }
  }
  const v = p.match(/^(.+?)\s+([+-]?\d[\d,.]*\s?[^\s\d]{0,3})$/)
  return v ? { name: v[1].trim(), value: v[2], change: null, note: null } : null
}

/** "KOSPI 5,221.17 (+6.21%)", "- 주요 종목: 마이크론(+7.3%), 테슬라(+5.2%)" 같은 숫자 줄 */
export function parseStatRow(line: string): StatRow | null {
  let s = line.trim().replace(/^[-·•]\s*/, '')
  let label: string | null = null
  const lm = s.match(/^([^:()\d]{1,10}):\s*(.+)$/)
  if (lm) {
    label = lm[1].trim()
    s = lm[2]
  }
  const items = s.split(/,\s+(?![^()]*\))/).map(parseStat)
  if (!items.length || items.some((i) => !i)) return null
  return { label, items: items as Stat[] }
}

/** 원문 칸 — 첫 번호 소제목 앞의 숫자 줄은 숫자판으로, 나머지는 소제목·점 목록·문단으로 */
export function parseDetail(lines: string[]): { stats: StatRow[]; blocks: DetailBlock[] } {
  const stats: StatRow[] = []
  const blocks: DetailBlock[] = []
  let seenNo = false
  for (const raw of lines) {
    const line = raw.trim()
    if (!line) continue
    const no = line.match(/^(\d+)\.\s*(.+)$/)
    if (no) {
      seenNo = true
      blocks.push({ t: 'h3', no: no[1], text: no[2] })
      continue
    }
    if (!seenNo) {
      const row = parseStatRow(line)
      if (row) {
        // KOSPI 줄 + KOSDAQ 줄처럼 이름표 없는 줄은 한 판으로
        const prev = stats[stats.length - 1]
        if (prev && !prev.label && !row.label) prev.items.push(...row.items)
        else stats.push(row)
        continue
      }
    }
    if (line.startsWith('→')) {
      const sub = line.replace(/^→\s*/, '')
      const last = blocks[blocks.length - 1]
      if (last?.t === 'li') last.subs.push(sub)
      else blocks.push({ t: 'p', text: `→ ${sub}` })
      continue
    }
    const li = line.match(/^[·•-]\s*(.+)$/)
    if (li) {
      // "반도체 → 외국인 순매수의 81%가…" — 앞의 짧은 말은 굵은 이름표로
      const lab = li[1].match(/^([^\s→,][^→,]{0,15}?)\s*→\s*(.+)$/)
      blocks.push(
        lab
          ? { t: 'li', label: lab[1].trim(), text: lab[2], subs: [] }
          : { t: 'li', label: null, text: li[1], subs: [] },
      )
      continue
    }
    blocks.push({ t: 'p', text: line })
  }
  return { stats, blocks }
}

/** 숫자+단위("6.21%", "2조 9천억 원", "1,324.8원")를 굵게 보여 줄 자리 */
export const NUMBER_TOKEN =
  /[+-]?\d[\d,.]*(?:\s?(?:조|억|만|천)(?:\s?\d[\d,.]*)?)*\s?(?:%p|%|bp|원|달러|포인트)/g

export type Piece = { b: boolean; text: string }
export function boldNumbers(text: string): Piece[] {
  const out: Piece[] = []
  let last = 0
  for (const m of text.matchAll(NUMBER_TOKEN)) {
    const i = m.index ?? 0
    if (i > last) out.push({ b: false, text: text.slice(last, i) })
    out.push({ b: true, text: m[0] })
    last = i + m[0].length
  }
  if (last < text.length) out.push({ b: false, text: text.slice(last) })
  return out
}

/** 읽는 시간(분) — 한글 1분 500자 */
export const readMinutes = (body: string) =>
  Math.max(1, Math.round(body.replace(/https?:\/\/\S+/g, '').replace(/\s+/g, '').length / 500))
