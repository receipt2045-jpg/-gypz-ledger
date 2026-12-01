// 오늘의 경제 글 '위쪽 캡처' 그림 (2026-12-01 결영: "텔레그램으로 보내줄 때 캡처본 위쪽 한장이랑 링크")
// 글 화면 맨 위(제목·날짜·한 줄 정리·오늘의 숫자 / 추천 기사·기사 제목)를 그대로 옮긴 그림을 satori 요소로 만든다.
// news-card 함수가 PNG로 굽고, telegram-post가 부부방에 링크와 같이 보낸다.
// 글 나누기 규칙은 앱(src/lib/postArticle.ts·newsOg.ts)과 같다 — 함수 묶음에 앱 코드를 못 넣어서 옮겨 적었다.
// Deno·브라우저 API를 쓰지 않는 순수 코드 — 노드 테스트(newsCard.test.ts)에서도 돈다.

export interface CardPost {
  title: string
  body: string
  /** YYYY-MM-DD */
  post_date: string
  kind: 'news' | 'market' | 'notice'
}

export interface Stat {
  name: string
  value: string | null
  change: string | null
}

export interface CardData {
  kindLabel: string
  title: string
  day: string
  /** 한 줄 정리 / 오늘의 추천 기사 */
  boxLabel: string
  boxLines: string[]
  /** 증시: 오늘의 숫자 */
  stats: Stat[]
  /** 증시: '왜?' 첫 문단 */
  why: string
  /** 뉴스: 분야별 기사 제목 */
  news: { section: string; headlines: string[] }[]
}

const WEEK = '일월화수목금토'
export function cardDay(d: string): string {
  const [y, m, day] = d.split('-').map(Number)
  return `${y}년 ${m}월 ${day}일 (${WEEK[new Date(y, m - 1, day).getDay()]})`
}

const HEAD = /^\s*(?:🔰|💌|💗|📖|📁|💡)️?\s*(.*)$/u

function sections(body: string): { title: string; lines: string[] }[] {
  const out: { title: string; lines: string[] }[] = []
  let cur = { title: '', lines: [] as string[] }
  for (const raw of body.replace(/\r\n/g, '\n').split('\n')) {
    const news = raw.match(/^\s*■\s*(.+)$/)
    const head = news ? null : raw.match(HEAD)
    if (news || head) {
      if (cur.title || cur.lines.some((l) => l.trim())) out.push(cur)
      cur = { title: `${news ? '■' : ''}${(news ? news[1] : head![1]).trim()}`, lines: [] }
      continue
    }
    cur.lines.push(raw)
  }
  if (cur.title || cur.lines.some((l) => l.trim())) out.push(cur)
  return out
}

function parseStat(piece: string): Stat | null {
  const p = piece.trim()
  const ch = p.match(/^(.+?)\s*\(([+\-−]?[\d.,]+%)\)\s*(?:\((.+)\))?$/)
  if (ch) {
    const nv = ch[1].match(/^(.+?)\s+(\d[\d,.]*)$/)
    return {
      name: (nv ? nv[1] : ch[1]).trim(),
      value: nv ? nv[2] : null,
      change: ch[2].replace('−', '-'),
    }
  }
  const v = p.match(/^(.+?)\s+([+-]?\d[\d,.]*\s?[^\s\d]{0,3})$/)
  return v ? { name: v[1].trim(), value: v[2], change: null } : null
}

/** 원문 칸의 첫 번호 소제목 앞 숫자 줄들 (KOSPI 5,221.17 (+6.21%) …) */
function statsOf(lines: string[]): Stat[] {
  const out: Stat[] = []
  for (const raw of lines) {
    const line = raw.trim()
    if (!line) continue
    if (/^\d+\.\s/.test(line)) break
    let s = line.replace(/^[-·•]\s*/, '')
    const lm = s.match(/^([^:()\d]{1,10}):\s*(.+)$/)
    if (lm) s = lm[2]
    const items = s.split(/,\s+(?![^()]*\))/).map(parseStat)
    if (items.length && items.every(Boolean)) out.push(...(items as Stat[]))
  }
  return out
}

export function cardData(post: CardPost): CardData {
  const secs = sections(post.body)
  const lead = secs.find((s) => /한\s*줄/.test(s.title))
  const pick = secs.find((s) => /딱\s*하나/.test(s.title))
  const detail = secs.find((s) => /원문|자세한/.test(s.title))
  const whySec = secs.find((s) => /^왜/.test(s.title))
  // 첫 문단만 (빈 줄 전까지)
  const whyLines: string[] = []
  for (const l of (whySec?.lines ?? []).map((x) => x.trim())) {
    if (l) whyLines.push(l)
    else if (whyLines.length) break
  }
  const why = whyLines.join(' ')
  const box = lead ?? pick
  let boxLines = (box?.lines ?? []).map((l) => l.trim()).filter(Boolean)
  if (pick && !lead) {
    const joined = boxLines.join(' ')
    boxLines = [joined.replace(/^\S+\s*\d+\s*번\s*뉴스\s*[,.]?\s*/, '') || joined]
  }
  if (!box) {
    boxLines = post.body
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !/^https?:\/\//.test(l))
      .slice(0, 2)
  }
  const news = secs
    .filter((s) => s.title.startsWith('■'))
    .map((s) => ({
      section: s.title.slice(1),
      headlines: s.lines
        .map((l) => l.trim())
        .filter((l) => /^\d+\.\s*/.test(l))
        .map((l) => l.replace(/^\d+\.\s*/, ''))
        .slice(0, 3),
    }))
    .filter((s) => s.headlines.length)
  return {
    kindLabel: post.kind === 'market' ? '증시 정리' : post.kind === 'news' ? '경제 뉴스' : '소식',
    title: post.title,
    day: cardDay(post.post_date),
    boxLabel: lead ? '한 줄 정리' : pick ? '오늘의 추천 기사' : '오늘의 경제',
    boxLines,
    stats: detail ? statsOf(detail.lines).slice(0, 6) : [],
    why,
    news,
  }
}

// ── 그림 (satori 요소: { type, props: { style, children } }) ──

type El = { type: string; props: { style?: Record<string, unknown>; children?: unknown } }
const h = (type: string, style: Record<string, unknown>, children?: unknown): El => ({
  type,
  props: {
    style: typeof children === 'string' ? { wordBreak: 'keep-all', ...style } : style,
    children,
  },
})

const INK = '#191F28'
const SUB = '#4E5968'
const CAP = '#8B95A1'
const BRAND = '#3182F6'
const UP = '#E5484D'
const DOWN = '#3182F6'

const H2 = (text: string) =>
  h('div', { display: 'flex', alignItems: 'center', marginTop: 52, marginBottom: 22 }, [
    h('div', { width: 8, height: 44, borderRadius: 4, background: BRAND, marginRight: 18 }),
    h('div', { fontSize: 44, fontWeight: 800, color: INK }, text),
  ])

/** 1080x1350 — 텔레그램·카톡에 사진으로 보내는 '글 위쪽 캡처' */
export function storyCard(d: CardData): El {
  const rows = d.stats.map((s, i) =>
    h(
      'div',
      {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '22px 34px',
        borderTop: i ? '2px solid #EEF0F3' : 'none',
      },
      [
        h('div', { fontSize: 38, fontWeight: 700, color: INK }, s.name),
        h('div', { display: 'flex', alignItems: 'center' }, [
          ...(s.value ? [h('div', { fontSize: 38, fontWeight: 800, color: INK }, s.value)] : []),
          ...(s.change
            ? [
                h(
                  'div',
                  {
                    fontSize: 36,
                    fontWeight: 800,
                    marginLeft: s.value ? 22 : 0,
                    color: s.change.startsWith('-') ? DOWN : UP,
                  },
                  `${s.change.startsWith('-') ? '▼' : '▲'}${s.change.replace(/^[+-]/, '')}`,
                ),
              ]
            : []),
        ]),
      ],
    ),
  )
  const newsBlocks = d.news.slice(0, 2).map((n) =>
    h('div', { display: 'flex', flexDirection: 'column' }, [
      H2(n.section),
      ...n.headlines.map((t, i) =>
        h('div', { display: 'flex', marginBottom: 18 }, [
          h(
            'div',
            {
              width: 50,
              height: 50,
              borderRadius: 25,
              background: INK,
              color: '#fff',
              fontSize: 28,
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginRight: 20,
              flexShrink: 0,
            },
            String(i + 1),
          ),
          h(
            'div',
            {
              fontSize: 36,
              fontWeight: 700,
              color: INK,
              lineHeight: 1.4,
              flex: 1,
              display: 'block',
              lineClamp: 2,
            },
            t,
          ),
        ]),
      ),
    ]),
  )
  return h(
    'div',
    {
      width: 1080,
      height: 1350,
      display: 'flex',
      flexDirection: 'column',
      background: '#fff',
      padding: '70px 72px',
      fontFamily: 'Pretendard',
      overflow: 'hidden',
      position: 'relative',
    },
    [
      h('div', { display: 'flex', justifyContent: 'space-between', alignItems: 'center' }, [
        h('div', { fontSize: 34, fontWeight: 800, color: BRAND }, '결영이네 오늘의 경제'),
        h('div', { fontSize: 28, fontWeight: 600, color: CAP }, 'moabuli.com'),
      ]),
      h('div', { fontSize: 32, fontWeight: 600, color: CAP, marginTop: 44 }, d.kindLabel),
      h(
        'div',
        {
          fontSize: 76,
          fontWeight: 800,
          color: INK,
          lineHeight: 1.25,
          marginTop: 10,
          letterSpacing: -2,
        },
        d.title,
      ),
      h(
        'div',
        {
          fontSize: 32,
          fontWeight: 600,
          color: CAP,
          marginTop: 22,
          paddingBottom: 34,
          borderBottom: '2px solid #E5E8EB',
        },
        d.day,
      ),
      h(
        'div',
        {
          display: 'flex',
          flexDirection: 'column',
          background: '#F2F7FF',
          borderRadius: 36,
          padding: '40px 44px',
          marginTop: 44,
        },
        [
          h('div', { fontSize: 30, fontWeight: 800, color: BRAND, marginBottom: 14 }, d.boxLabel),
          ...d.boxLines
            .slice(0, 3)
            .map((l) =>
              h(
                'div',
                { fontSize: 44, fontWeight: 800, color: INK, lineHeight: 1.45, marginTop: 4 },
                l,
              ),
            ),
        ],
      ),
      ...(rows.length
        ? [
            H2('오늘의 숫자'),
            h(
              'div',
              {
                display: 'flex',
                flexDirection: 'column',
                border: '2px solid #E5E8EB',
                borderRadius: 32,
              },
              rows,
            ),
          ]
        : newsBlocks),
      ...(rows.length && d.why
        ? [
            H2('왜?'),
            h('div', { fontSize: 36, fontWeight: 600, color: '#333D4B', lineHeight: 1.6 }, d.why),
          ]
        : []),
    ]
      .map((el) =>
        el.props.style?.position
          ? el
          : { ...el, props: { ...el.props, style: { flexShrink: 0, ...el.props.style } } },
      )
      .concat([
        h(
          'div',
          {
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: 150,
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center',
            paddingBottom: 46,
            backgroundImage: 'linear-gradient(to bottom, rgba(255,255,255,0), #fff 55%)',
          },
          h('div', { fontSize: 30, fontWeight: 700, color: SUB }, '전체 글은 링크에서 이어 봐요 →'),
        ),
      ]),
  )
}

/**
 * 1200x630 — 카톡 링크 미리보기 그림. 위쪽 캡처와 같은 모양의 가로판
 * (2026-12-01 결영: "미리보기 자체를 캡처본으로" — 카톡이 가로로 잘라서 세로 캡처는 통째로 못 쓴다).
 * 증시: 숫자 4개까지 한 줄(2개 이하면 지수 값도), 뉴스: 분야별 첫 기사 제목 한 줄씩.
 */
export function ogCard(d: CardData): El {
  const stats = d.stats.slice(0, 4)
  const statRow = h(
    'div',
    { display: 'flex', marginTop: 22, border: '2px solid #E5E8EB', borderRadius: 26 },
    stats.map((s, i) =>
      h(
        'div',
        {
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          flex: 1,
          padding: '16px 8px',
          borderLeft: i ? '2px solid #EEF0F3' : 'none',
        },
        [
          h('div', { fontSize: 30, fontWeight: 700, color: INK }, s.name),
          h(
            'div',
            {
              fontSize: 40,
              fontWeight: 800,
              marginTop: 2,
              color: s.change ? (s.change.startsWith('-') ? DOWN : UP) : INK,
            },
            s.change
              ? `${stats.length <= 2 && s.value ? `${s.value}  ` : ''}${s.change.startsWith('-') ? '▼' : '▲'}${s.change.replace(/^[+-]/, '')}`
              : (s.value ?? ''),
          ),
        ],
      ),
    ),
  )
  const newsRows = h(
    'div',
    { display: 'flex', flexDirection: 'column', marginTop: 22 },
    d.news.slice(0, 2).map((n, i) =>
      h('div', { display: 'flex', alignItems: 'center', marginTop: i ? 14 : 0 }, [
        h(
          'div',
          {
            fontSize: 26,
            fontWeight: 800,
            color: '#fff',
            background: INK,
            borderRadius: 999,
            padding: '6px 18px',
            marginRight: 16,
            flexShrink: 0,
          },
          n.section,
        ),
        h(
          'div',
          {
            fontSize: 34,
            fontWeight: 700,
            color: INK,
            flex: 1,
            display: 'block',
            lineClamp: 1,
          },
          n.headlines[0],
        ),
      ]),
    ),
  )
  return h(
    'div',
    {
      width: 1200,
      height: 630,
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      background: '#fff',
      padding: '36px 64px',
      fontFamily: 'Pretendard',
    },
    [
      h('div', { display: 'flex', justifyContent: 'space-between', alignItems: 'center' }, [
        h('div', { fontSize: 32, fontWeight: 800, color: BRAND }, '결영이네 오늘의 경제'),
        h('div', { fontSize: 30, fontWeight: 600, color: CAP }, d.day),
      ]),
      h(
        'div',
        {
          fontSize: 76,
          fontWeight: 800,
          color: INK,
          marginTop: 10,
          lineHeight: 1.2,
          letterSpacing: -2,
        },
        d.title,
      ),
      h(
        'div',
        {
          display: 'flex',
          flexDirection: 'column',
          background: '#F2F7FF',
          borderRadius: 30,
          padding: '24px 34px',
          marginTop: 20,
        },
        [
          h('div', { fontSize: 26, fontWeight: 800, color: BRAND, marginBottom: 6 }, d.boxLabel),
          h(
            'div',
            {
              fontSize: 40,
              fontWeight: 800,
              color: INK,
              lineHeight: 1.4,
              display: 'block',
              lineClamp: 2,
            },
            d.boxLines.join(' '),
          ),
        ],
      ),
      ...(stats.length ? [statRow] : d.news.length ? [newsRows] : []),
    ],
  )
}
