// 카페 「결영 X 머니그랩 게시판」 글 → 모아불리 칼럼 (2026-12-01, 사용법 README.md)
// 받아 둔 글은 .cache/cafe/<글 번호>.json — 없으면 fetch-cafe.cjs로 먼저 받는다
// 카페 칼럼(네이버 스마트에디터 HTML) → 모아불리 칼럼 JSON (2026-12-01)
const fs = require('fs')
const path = require('path')
const REPO = path.resolve(__dirname, '../..')
const { JSDOM } = require(path.join(REPO, 'node_modules/jsdom'))
const CACHE = path.join(__dirname, '.cache/cafe')

const SKIP = new Set([1595]) // 소비 요정 1일차 — 3줄 공지
const BOARD = { 36: '부자 마인드', 37: '절약', 38: '부수입', 39: '주식', 40: '부동산' }
const CATEGORY = { 36: '재테크', 37: '짠테크', 38: '짠테크', 39: '재테크', 40: '내집마련' }

const clean = (s) =>
  s
    .replace(/[\u200b\ufeff]/g, '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const DROP_LINE = [
  /^안녕하세요[,!.]?$/,
  /결영이네\s*머니그랩\s*(입니다|이에요|예요)/,
  /^안녕하세요,?\s*결영이네/,
  /^결영이네(입니다|예요|이에요)/,
  /^(안녕하세요,?\s*)?(결영이네\s*)?머니그랩\s*(입니다|이에요|예요)/,
  /^렛츠고[!~.]*$/i,
  /^이번에는\s*\(\s*\d+\.\s*\d+\.\s*\d+\s*\)$/,
  /^둘이서 함께하는 부의 첫걸음/,
]
const isHashtags = (t) => /^(#\S+\s*)+$/.test(t)
const OPS = /^[↓→＋+=↑]$/
function numOf(t) {
  let m = t.match(/^【\s*(\d+)\s*】\s*(.*)$/)
  if (m) return { no: Number(m[1]), rest: m[2], box: true }
  m = t.match(/^(\d+)\s*[.)]\s*(\S.*)$/)
  if (m && !/^\d+\s*\.\s*\d/.test(t)) return { no: Number(m[1]), rest: m[2] }
  m = t.match(/^([①-⑳])\s*(.+)$/)
  if (m) return { no: m[1].charCodeAt(0) - 0x2460 + 1, rest: m[2] }
  return null
}
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu

/** 한 줄 → 조각 배열 (짝수 칸 보통, 홀수 칸 굵게) */
function lineSegs(p) {
  const runs = []
  const walk = (node, bold) => {
    for (const ch of node.childNodes) {
      if (ch.nodeType === 3) runs.push([ch.textContent.replace(/[\u200b\ufeff]/g, '').replace(/\u00a0/g, ' '), bold])
      else if (ch.nodeType === 1) walk(ch, bold || /^(B|STRONG)$/.test(ch.tagName))
    }
  }
  walk(p, false)
  const out = ['']
  for (const [t, b] of runs) {
    if (!t) continue
    if (b === ((out.length - 1) % 2 === 1)) out[out.length - 1] += t
    else out.push(t)
  }
  return out
}


const segText = (segs) => segs.join('')

function normSegs(segs) {
  // 공백 정리, 빈 굵게 칸 합치기
  const flat = []
  segs.forEach((s, i) => flat.push([s.replace(/\s+/g, ' '), i % 2 === 1]))
  const out = ['']
  for (const [t, b] of flat) {
    if (!t) continue
    const last = (out.length - 1) % 2 === 1
    if (last === b || (!t.trim() && !b)) out[out.length - 1] += t
    else if (!t.trim()) out[out.length - 1] += t
    else out.push(t)
  }
  // 앞뒤 공백
  out[0] = out[0].replace(/^\s+/, '')
  out[out.length - 1] = out[out.length - 1].replace(/\s+$/, '')
  // 굵게 칸 앞뒤 공백은 보통 칸으로
  for (let i = 1; i < out.length; i += 2) {
    const m = out[i].match(/^(\s*)(.*?)(\s*)$/)
    out[i] = m[2]
    out[i - 1] += m[1]
    if (out[i + 1] === undefined) out.push('')
    out[i + 1] = m[3] + out[i + 1]
  }
  while (out.length > 1 && out[out.length - 1] === '' && out.length % 2 === 0) out.pop()
  return out.length === 2 && out[1] === '' ? [out[0]] : out
}

function joinLines(lines) {
  // 카페에서 화면 폭에 맞춰 끊은 줄을 한 문단으로
  const segs = ['']
  lines.forEach((l, li) => {
    l.segs.forEach((s, i) => {
      const bold = i % 2 === 1
      const curBold = (segs.length - 1) % 2 === 1
      const text = li > 0 && i === 0 ? ' ' + s : s
      if (bold === curBold) segs[segs.length - 1] += text
      else segs.push(text)
    })
    if (li > 0 && l.segs.length && l.segs[0] === '' && l.segs.length > 1) {
      // 굵게로 시작하는 줄 앞 띄어쓰기
    }
  })
  // 줄 경계 띄어쓰기: 굵게로 시작한 줄은 앞 칸 끝에 공백
  return normSegs(segs.map((s, i) => s))
}

function convert(id, menuId) {
  const a = JSON.parse(fs.readFileSync(path.join(CACHE, `${id}.json`), 'utf8')).result.article
  const d = new JSDOM(a.contentHtml).window.document
  const raw = [] // {k:'line', segs, fs, bold, text} | {k:'gap'} | blocks
  for (const c of d.querySelectorAll('.se-main-container > .se-component')) {
    const cls = c.classList
    if (cls.contains('se-text')) {
      for (const p of c.querySelectorAll('p.se-text-paragraph')) {
        const text = clean(p.textContent)
        if (!text) {
          raw.push({ k: 'gap' })
          continue
        }
        const sizes = [...p.querySelectorAll('span')]
          .filter((s) => clean(s.textContent))
          .map((s) => Number((s.className.match(/se-fs-fs(\d+)/) || [])[1] || 0))
          .filter(Boolean)
        const fs = sizes.length ? Math.max(...sizes) : 16
        const segs = lineSegs(p)
        const allBold = segs.filter((_, i) => i % 2 === 1).join('').replace(/\s/g, '').length >= text.replace(/\s/g, '').length * 0.9
        raw.push({ k: 'line', segs, fs, bold: allBold, text })
      }
      raw.push({ k: 'gap' })
    } else if (cls.contains('se-image') || cls.contains('se-imageStrip') || cls.contains('se-imageGroup')) {
      for (const img of c.querySelectorAll('img')) {
        let src = img.getAttribute('data-lazy-src') || img.getAttribute('src') || ''
        if (!/pstatic\.net/.test(src)) continue
        src = src.replace(/\?type=\w+$/, '') + '?type=w800'
        const cap = clean(c.querySelector('.se-caption')?.textContent || '')
        raw.push({ k: 'img', src, cap: cap || undefined })
      }
      raw.push({ k: 'gap' })
    } else if (cls.contains('se-table')) {
      const rows = [...c.querySelectorAll('tr')].map((tr) =>
        [...tr.querySelectorAll('td,th')].map((td) =>
          [...td.querySelectorAll('p')].map((p) => clean(p.textContent)).filter(Boolean).join('\n') || clean(td.textContent),
        ),
      )
      raw.push({ k: 'table', rows: rows.filter((r) => r.some(Boolean)) })
      raw.push({ k: 'gap' })
    } else if (cls.contains('se-quotation')) {
      const q = [...c.querySelectorAll('.se-quote p, .se-quote')].map((p) => clean(p.textContent)).filter(Boolean)
      const cite = clean(c.querySelector('.se-cite')?.textContent || '')
      raw.push({ k: 'table', rows: [[[...new Set(q)].join('\n') + (cite ? '\n' + cite : '')]] })
      raw.push({ k: 'gap' })
    } else if (cls.contains('se-oglink')) {
      const href = c.querySelector('a')?.getAttribute('href') || ''
      const title = clean(c.querySelector('.se-oglink-title')?.textContent || '') || href
      if (href) raw.push({ k: 'link', url: href, title })
      raw.push({ k: 'gap' })
    } else {
      raw.push({ k: 'gap' }) // 가로줄·스티커
    }
  }

  // 본문 글자 크기 = 가장 많이 쓴 크기
  const cnt = {}
  raw.filter((r) => r.k === 'line').forEach((r) => (cnt[r.fs] = (cnt[r.fs] || 0) + r.text.length))
  const bodyFs = Number(Object.entries(cnt).sort((x, y) => y[1] - x[1])[0]?.[0] || 16)

  // 줄 걸러내기 → 빈 줄·사진·표로 나뉜 줄 묶음
  const seq = [] // {k:'grp', lines} | 다른 칸
  let grp = []
  const endGrp = () => {
    if (grp.length) seq.push({ k: 'grp', lines: grp })
    grp = []
  }
  for (const r of raw) {
    if (r.k === 'gap') {
      endGrp()
      continue
    }
    if (r.k !== 'line') {
      endGrp()
      seq.push(r)
      continue
    }
    const t = r.text.replace(EMOJI, '').trim()
    if (!t || DROP_LINE.some((re) => re.test(t)) || isHashtags(t)) {
      endGrp()
      continue
    }
    // 문장 끝에 붙은 "렛츠고!!!"는 떼기
    if (/\s렛츠고[!~.]*$/.test(t)) {
      const cut = (x) => x.replace(/\s*렛츠고[!~.]*\s*$/, '')
      const segs = [...r.segs]
      segs[segs.length - 1] = cut(segs[segs.length - 1])
      if (!segs[segs.length - 1] && segs.length > 1) segs[segs.length - 2] = cut(segs[segs.length - 2])
      grp.push({ ...r, segs, text: cut(r.text), t: cut(t), num: numOf(t) })
      continue
    }
    grp.push({ ...r, t, num: numOf(t) })
  }
  endGrp()

  const blocks = []
  let hasHead = false
  const pushPara = (ls) => {
    if (!ls.length) return
    // ↓ · ＋ 만 있는 줄이 끼면 흐름 그림
    if (ls.some((l) => OPS.test(l.t)) && ls.length >= 3) {
      blocks.push({ t: 'flow', steps: ls.map((l) => l.t) })
      return
    }
    const nums = ls.filter((l) => l.num && !l.num.box).length
    if (nums >= 2 || (nums === 1 && ls[0].num && !ls[0].num.box)) {
      const its = []
      const lead = []
      for (const l of ls) {
        if (l.num && !l.num.box) its.push([l])
        else if (its.length) its[its.length - 1].push(l)
        else lead.push(l)
      }
      pushPara(lead)
      blocks.push({
        t: 'list',
        items: its.map((g) => {
          const s = joinLines(g)
          const strip = (x) => x.replace(/^\s*(\d+\s*[.)]|[①-⑳])\s*/, '')
          if (s[0].trim()) s[0] = strip(s[0])
          else if (s[1]) s[1] = strip(s[1])
          return normSegs(s)
        }),
      })
      return
    }
    const em = ls.every((l) => l.bold && l.fs > bodyFs) || ls.every((l) => l.fs > bodyFs + 2)
    blocks.push(em ? { t: 'p', s: joinLines(ls), em: true } : { t: 'p', s: joinLines(ls) })
  }
  for (const it of seq) {
    if (it.k === 'grp') {
      const ls = it.lines
      const first = ls[0]
      const big = first.fs > bodyFs
      const headNo =
        first.num && (first.num.box || (big && first.bold)) && first.t.length <= 60 ? first.num : null
      const plainHead =
        !first.num && ls.length === 1 && first.bold && big && first.t.length <= 18 && !/[.!~。]$/.test(first.t) && !/렛츠고/.test(first.t) && !/^(<.*>\s*)?(정리하면|정리해\s?보면|정리하자면|요약하면|오늘의 정리|한 줄 정리|총평)/.test(first.t)
      if (headNo || plainHead) {
        let text = headNo ? headNo.rest : first.t
        let i = 1
        // 두 줄로 끊긴 소제목 잇기
        while (i < ls.length && ls[i].fs === first.fs && ls[i].bold === first.bold && !ls[i].num && (text + ' ' + ls[i].t).length <= 60) {
          text += ' ' + ls[i].t
          i++
        }
        hasHead = true
        blocks.push(headNo ? { t: 'h', no: headNo.no, text: text.trim() } : { t: 'h', text: text.trim() })
        pushPara(ls.slice(i))
        continue
      }
      pushPara(ls)
      continue
    }
    if (it.k === 'img') blocks.push({ t: 'img', src: it.src, ...(it.cap ? { cap: it.cap } : {}) })
    else if (it.k === 'link') blocks.push({ t: 'link', url: it.url, title: it.title })
    else if (it.k === 'table') {
      const cols = Math.max(...it.rows.map((r) => r.length))
      if (cols <= 1) {
        const lines = it.rows.map((r) => r[0]).join('\n').split('\n').map((x) => x.trim()).filter(Boolean)
        if (lines.length >= 3 && lines.some((l) => OPS.test(l))) blocks.push({ t: 'flow', steps: lines })
        else if (lines.length) blocks.push({ t: 'box', lines })
      } else blocks.push({ t: 'table', rows: it.rows })
    }
  }


  // 이어진 목록 합치기 (빈 줄로 띄운 번호 줄)
  const merged = []
  for (const b of blocks) {
    const prev = merged[merged.length - 1]
    if (b.t === 'list' && prev?.t === 'list') prev.items.push(...b.items)
    else merged.push(b)
  }
  // 정리하면 + 목록 → 정리 상자
  const out = []
  for (let i = 0; i < merged.length; i++) {
    const b = merged[i]
    const n = merged[i + 1]
    const txt = b.t === 'p' ? b.s.join('').trim() : ''
    if (b.t === 'p' && n?.t === 'list' && /^(<.*>\s*)?(정리하면|정리해\s?보면|정리하자면|요약하면|오늘의 정리|한 줄 정리|총평)/.test(txt) && txt.length < 40) {
      out.push({ t: 'sum', title: txt.replace(/[:：]$/, ''), items: n.items })
      i++
      continue
    }
    out.push(b)
  }

  // 시리즈 이름 — 맨 앞 한 칸 상자("결영이네 부동산 뜯어보기 ⑪ · 재개발 빌라")
  let series
  if (out[0]?.t === 'box' && out[0].lines.length === 1 && out[0].lines[0].length <= 40 && /뜯어보기|왕초보|시리즈|①|②|③|④|⑤|⑥|⑦|⑧|⑨|⑩|⑪|⑫/.test(out[0].lines[0])) {
    series = out.shift().lines[0]
  }
  // 표지 — 첫 사진. 글 맨 앞이면 본문에서 뺀다
  let cover
  const firstImg = out.findIndex((b) => b.t === 'img')
  // 글 맨 앞 사진만 표지(카페용 표지 카드). 중간 사진(기사 캡처 등)은 본문에 두고 표지는 그림으로
  if (firstImg === 0) {
    cover = out[0].src
    out.shift()
  }
  // 앞뒤 빈 문단 정리
  const body = out.filter((b) => !(b.t === 'p' && !b.s.join('').trim()))

  // 설명 한 줄 — 첫 문단(들)
  let sub = ''
  for (const b of body) {
    if (b.t !== 'p') {
      if (sub) break
      continue
    }
    sub = (sub ? sub + ' ' : '') + b.s.join('').trim()
    if (sub.length >= 45) break
  }
  sub = sub.replace(/\s+/g, ' ')
  if (sub.length > 90) sub = sub.slice(0, 88).replace(/\s+\S*$/, '') + '…'

  const text = body
    .map((b) => (b.t === 'p' ? b.s.join('') : b.t === 'list' || b.t === 'sum' ? b.items.map((x) => x.join('')).join('') : b.t === 'box' ? b.lines.join('') : b.t === 'h' ? b.text : ''))
    .join('')
  const minutes = Math.max(1, Math.round(text.replace(/\s/g, '').length / 500))
  const date = new Date(a.writeDate).toISOString().slice(0, 10)
  const writer = a.writer?.nick || ''
  return {
    index: {
      id,
      title: clean(a.subject),
      sub,
      date: new Date(a.writeDate + 9 * 3600e3).toISOString().slice(0, 10),
      board: BOARD[menuId],
      category: CATEGORY[menuId],
      writer: writer === '머니그랩' ? '머니그랩' : '결영이네',
      minutes,
      ...(cover ? { cover } : {}),
    },
    body: {
      id,
      title: clean(a.subject),
      ...(series ? { series } : {}),
      blocks: body,
    },
    hasHead,
    date,
  }
}

const ids = fs.readFileSync(path.join(__dirname, 'cafe-ids.txt'), 'utf8').trim().split(/\s+/).map((x) => x.split(':').map(Number))
fs.mkdirSync(CACHE, { recursive: true })
const index = []
fs.mkdirSync(path.join(REPO, 'public/columns'), { recursive: true })
const report = []
for (const [id, m] of ids) {
  if (SKIP.has(id)) continue
  const r = convert(id, m)
  index.push(r.index)
  fs.writeFileSync(path.join(REPO, 'public/columns', `${id}.json`), JSON.stringify(r.body))
  const kinds = {}
  r.body.blocks.forEach((b) => (kinds[b.t] = (kinds[b.t] || 0) + 1))
  report.push(`${id} ${r.index.date} ${r.index.minutes}분 ${r.hasHead ? 'H' : '-'} ${r.index.cover ? 'C' : '-'} ${JSON.stringify(kinds)} ${r.index.title.slice(0, 30)}`)
}
// 있던 목록과 합친다 — 모아불리에서 쓴 글(source 'moabuli')과 표지 글씨(coverText)는 그대로 둔다
const old = JSON.parse(fs.readFileSync(path.join(REPO, 'src/lib/columns.json'), 'utf8'))
for (const e of index) {
  const prev = old.find((o) => o.id === e.id)
  if (prev?.coverText) e.coverText = prev.coverText
}
index.push(...old.filter((o) => o.source === 'moabuli'))
index.sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : y.id - x.id))
fs.writeFileSync(path.join(REPO, 'src/lib/columns.json'), JSON.stringify(index, null, 1))
console.log(report.join('\n'))
console.log('count', index.length)
