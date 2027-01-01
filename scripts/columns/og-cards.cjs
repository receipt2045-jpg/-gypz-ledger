// 썸네일 (2026-12-08 결영 확정: 선명한 사진 + 페이퍼로지 ExtraBold 흰 글씨 한 줄 + 가는 검정 외곽선 + 단어 하나 파란색)
// 처음엔 흐린 사진 + 부크크 명조였는데, 사이트(흰 바탕·고딕·파란색)와 너무 안 어울려서 바꿨다.
//
// 만드는 그림
//   칼럼  public/og/column/<번호>.jpg   — 카톡 링크 미리보기 1200x630
//         public/thumbs/column-<번호>.jpg — 자료 나눔 목록 표지 (가로 3:2)
//         public/thumbs/s/column-<번호>.webp — 같은 그림, 작은 목록용 폭 320 (2027-01-02)
//   자료  public/thumbs/<slug>.jpg — thumb-photos.json의 shares
//
// 쓰는 법
//   node scripts/columns/og-cards.cjs              칼럼 전부 + 자료 전부
//   node scripts/columns/og-cards.cjs 1646,100001  그 칼럼만
//   node scripts/columns/og-cards.cjs shares       자료만
// 글씨: thumb-photos.json의 tags(칼럼) · shares(자료). 글꼴은 저장소에 있는 scripts/columns/fonts/Paperlogy-8ExtraBold.woff2
//   (페이퍼로지 — OFL 무료 글꼴, 저장소에 같이 넣어 써도 된다)
// 사진: thumb-photos.json — 처음 한 번 Unsplash에서 받아 .cache/photos에 둔다
const fs = require('fs')
const path = require('path')
const { execFileSync } = require('child_process')
const { pathToFileURL } = require('url')

const S = __dirname
const REPO = path.resolve(__dirname, '../..')
const OG = path.join(REPO, 'public/og/column')
const THUMBS = path.join(REPO, 'public/thumbs')
// 임시 파일·크롬 프로필은 저장소 밖에 — 저장소 안에 두면 개발 서버(vite)가 지켜보다 멈춘다
const TMP = path.join(require('os').tmpdir(), 'moabuli-og-cards')
const PHOTO_DIR = path.join(S, '.cache/photos')
for (const d of [OG, THUMBS, path.join(THUMBS, 's'), TMP, PHOTO_DIR]) fs.mkdirSync(d, { recursive: true })

const FONT = path.join(S, 'fonts/Paperlogy-8ExtraBold.woff2')
if (!fs.existsSync(FONT)) throw new Error(`글꼴이 없어요: ${FONT}`)
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const CONF = JSON.parse(fs.readFileSync(path.join(S, 'thumb-photos.json'), 'utf8'))

// 제목 주제 → 사진 묶음 — 앞에서부터 처음 맞는 것 (src/lib/columns.ts의 TOPIC과 같은 흐름)
const TOPIC = [
  [/엔비디아|젠슨|AI/, 'robot'],
  [/환율|원화|달러/, 'money'],
  [/재건축|재개발|분담금|비례율|사옥|빌딩|오피스텔|은마|장위|철산|공급/, 'building'],
  [/전세|월세|전월세|청약|신혼희망|빌라|입주/, 'key'],
  [/대책|정책|세제|개편|허가|선거|지시|이전|규제|포퓰리즘|부채/, 'paper'],
  [/금리|이자|대출|코픽스|주담대|FOMC|채권|국채|TGA|바이백|물가/, 'coin'],
  [/예금|저축|자산|증안펀드|ETF|애프터마켓|상장/, 'piggy'],
  [/버핏|멘탈|마인드|바겐세일/, 'hearts'],
  [/재테크|시작|신혼부부/, 'star'],
  [/집값|아파트|부동산|서울|수도권|지방|내집/, 'house'],
  [/주식|주가|증시|코스피|코스닥|삼성전자|시장|고용/, 'chart'],
]
const BOARD_TOPIC = { 부동산: 'house', 주식: 'chart', '부자 마인드': 'hearts', 절약: 'piggy', 부수입: 'money' }
const topicOf = (c) => (TOPIC.find(([re]) => re.test(c.title)) || [null, BOARD_TOPIC[c.board] || 'star'])[1]

/** 칼럼마다 사진 — 같은 주제 칼럼끼리 번호순으로 묶음을 돌려 쓴다(겹치지 않게) */
function columnPhotos(cols) {
  const seen = {}
  const out = {}
  for (const c of [...cols].sort((a, b) => a.id - b.id)) {
    const t = topicOf(c)
    const pool = CONF.topics[t]
    const i = (seen[t] = (seen[t] ?? -1) + 1)
    out[c.id] = CONF.columns[c.id] || pool[i % pool.length]
  }
  return out
}

/** 썸네일 글씨 [줄들, 파란 단어] — tags에 없으면 표지 큰 글씨 첫 줄(파란 단어 없이) */
function tagOf(c) {
  const t = CONF.tags?.[c.id]
  if (t) return [[t[0]], t[1]]
  const first = (c.coverText && c.coverText[0]) || c.title.replace(/\s*[(（｜|].*$/, '').trim()
  return [[first], null]
}

async function photoFile(id) {
  const f = path.join(PHOTO_DIR, `${id}.jpg`)
  if (fs.existsSync(f) && fs.statSync(f).size > 10000) return f
  const res = await fetch(`https://images.unsplash.com/${id}?w=1600&q=80&fm=jpg&fit=crop`)
  if (!res.ok) throw new Error(`사진 못 받음 ${id}: ${res.status}`)
  fs.writeFileSync(f, Buffer.from(await res.arrayBuffer()))
  return f
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// w·h = 화면 크기(css px), scale = 저장 배율
const SIZES = {
  og: { w: 1200, h: 630, scale: 1 },
  card: { w: 600, h: 400, scale: 1.5 },
  small: { w: 600, h: 400, scale: 320 / 600 },
}

const BLUE = '#3d8bff' // 사이트 파란색(#3182F6)보다 살짝 밝게 — 검정 외곽선 위에서 잘 보이게
function marked(lines, key) {
  const at = key ? lines.findIndex((l) => l.includes(key)) : -1
  return lines.map((l, i) => {
    if (i !== at) return esc(l)
    const k = l.indexOf(key)
    return `${esc(l.slice(0, k))}<em>${esc(key)}</em>${esc(l.slice(k + key.length))}`
  })
}

// 2026-12-08 결영: A안(선명한 사진·작은 글씨) → "조금 더 두껍게" → 글꼴 9개 중 페이퍼로지 → "분홍 말고 파란색"
//   → "풍선 효과 빼봐" → "외곽선 줄여서" → 확정
function html(lines, key, photo, { w, h }) {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>
@font-face{font-family:PL;src:url("${pathToFileURL(FONT).href}")}
html,body{margin:0}
body{width:${w}px;height:${h}px;overflow:hidden;position:relative;background:#222}
.p{position:absolute;inset:0;background:url("${pathToFileURL(photo).href}") center 40%/cover;
 filter:grayscale(.3) sepia(.22) saturate(.85) brightness(.82) contrast(1.04)}
.v{position:absolute;inset:0;background:radial-gradient(ellipse at center,rgba(20,14,10,.28),rgba(20,14,10,.12) 70%)}
.t{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;
 text-align:center;font-family:PL,sans-serif;color:#fff;line-height:1.12;letter-spacing:-0.05em}
.l{white-space:nowrap;paint-order:stroke fill}
em{font-style:normal;color:${BLUE}}
</style></head><body><div class="p"></div><div class="v"></div>
<div class="t">${marked(lines, key).map((l) => `<span class="l">${l}</span>`).join('')}</div>
<script>
document.fonts.load('80px PL').then(() => {
  const L = [...document.querySelectorAll('.l')]
  const W = ${w} * 0.86
  let fs = ${h} * (L.length > 1 ? 0.16 : 0.19)
  const set = () => L.forEach((l) => {
    l.style.fontSize = fs + 'px'
    l.style.webkitTextStroke = (fs * 0.07) + 'px #111'
    l.style.filter = 'drop-shadow(0 ' + (fs * 0.07) + 'px ' + (fs * 0.06) + 'px rgba(0,0,0,.45))'
  })
  set()
  // 줄들이 같은 크기 — 가장 긴 줄이 폭에 맞을 때까지 줄인다
  while (Math.max(...L.map((l) => l.offsetWidth)) > W && fs > 14) { fs -= 1; set() }
})
</script></body></html>`
}

function shoot(file, lines, key, photo, kind) {
  const size = SIZES[kind]
  const f = path.join(TMP, `${path.basename(file)}.html`)
  fs.writeFileSync(f, html(lines, key, photo, size))
  execFileSync(CHROME, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files',
    ...(process.platform === 'linux' ? ['--no-sandbox'] : []),
    '--virtual-time-budget=4000', `--force-device-scale-factor=${size.scale}`,
    `--window-size=${size.w},${size.h}`, `--user-data-dir=${path.join(TMP, 'chrome')}`,
    `--screenshot=${file}`, pathToFileURL(f).href,
  ], { stdio: 'ignore' })
  if (!fs.existsSync(file)) throw new Error(`그림을 못 만들었어요: ${file}`)
}

async function main() {
  const arg = process.argv[2]
  const cols = JSON.parse(fs.readFileSync(path.join(REPO, 'src/lib/columns.json'), 'utf8'))
  const photos = columnPhotos(cols)
  if (arg !== 'shares') {
    const only = arg ? arg.split(',').map(Number) : null
    for (const c of cols) {
      if (only && !only.includes(c.id)) continue
      const p = await photoFile(photos[c.id])
      const [lines, key] = tagOf(c)
      shoot(path.join(OG, `${c.id}.jpg`), lines, key, p, 'og')
      shoot(path.join(THUMBS, `column-${c.id}.jpg`), lines, key, p, 'card')
      shoot(path.join(THUMBS, 's', `column-${c.id}.webp`), lines, key, p, 'small')
      process.stdout.write(c.id + ' ')
    }
  }
  if (!arg || arg === 'shares') {
    for (const [slug, s] of Object.entries(CONF.shares)) {
      const p = await photoFile(s.photo)
      shoot(path.join(THUMBS, `${slug}.jpg`), s.lines, s.key, p, 'card')
      shoot(path.join(THUMBS, 's', `${slug}.webp`), s.lines, s.key, p, 'small')
      process.stdout.write(slug + ' ')
    }
  }
  console.log('done')
}
main().catch((e) => {
  console.error(e.message)
  process.exit(1)
})
