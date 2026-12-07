// 썸네일 (2026-12-08 결영: 유튜브 썸네일처럼 "뒤쪽에 사진 + 부크크체 제목은 중간 가운데")
// 사진 위에 부크크 명조 굵게 — 흰 글씨 · 얇은 검은 테두리 · 바깥에 하얀 빛 번짐.
//
// 만드는 그림
//   칼럼  public/og/column/<번호>.jpg   — 카톡 링크 미리보기 1200x630
//         public/thumbs/column-<번호>.jpg — 자료 나눔 목록 표지 (가로 3:2)
//   자료  public/thumbs/<slug>.jpg — thumb-photos.json의 shares
//
// 쓰는 법
//   node scripts/columns/og-cards.cjs              칼럼 전부 + 자료 전부
//   node scripts/columns/og-cards.cjs 1646,100001  그 칼럼만
//   node scripts/columns/og-cards.cjs shares       자료만
// 글꼴: BOOKK_FONT(부크크 명조 Bold ttf 경로), 없으면 scripts/columns/.cache/fonts/BookkMyungjo_Bold.ttf
//   (부크크 무료 글꼴 https://bookk.co.kr/bookkfont — GitHub column-publish가 받아 둔다)
// 사진: thumb-photos.json — 처음 한 번 Unsplash에서 받아 .cache/photos에 둔다
const fs = require('fs')
const path = require('path')
const { execFileSync } = require('child_process')
const { pathToFileURL } = require('url')

const S = __dirname
const REPO = path.resolve(__dirname, '../..')
const OG = path.join(REPO, 'public/og/column')
const THUMBS = path.join(REPO, 'public/thumbs')
const TMP = path.join(S, '.cache/thumb')
const PHOTO_DIR = path.join(S, '.cache/photos')
for (const d of [OG, THUMBS, TMP, PHOTO_DIR]) fs.mkdirSync(d, { recursive: true })

const FONT = process.env.BOOKK_FONT || path.join(S, '.cache/fonts/BookkMyungjo_Bold.ttf')
if (!fs.existsSync(FONT)) throw new Error(`부크크 명조 글꼴이 없어요: ${FONT}`)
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

/** 표지 큰 글씨가 없으면 제목 앞부분을 두 줄로 */
function linesOf(c) {
  if (CONF.lines?.[c.id]) return CONF.lines[c.id]
  if (c.coverText && c.coverText.length) return c.coverText
  const main = c.title.replace(/\s*[(（｜|].*$/, '').trim()
  const words = main.split(/\s+/)
  const half = Math.ceil(words.length / 2)
  return words.length > 1 ? [words.slice(0, half).join(' '), words.slice(half).join(' ')] : [main]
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
}

// 2026-12-08 결영: "빛번짐 없애고, 중요한 키워드 하나는 핑크색으로" — key가 처음 나오는 곳 하나만 핑크
// 2026-12-08 결영: "핑크가 너무 강렬하니 채도 낮춰, 외곽선 줄이고"
const PINK = '#EFA0BA'
function marked(lines, key) {
  const at = key ? lines.findIndex((l) => l.includes(key)) : -1
  return lines.map((l, i) => {
    if (i !== at) return esc(l)
    const k = l.indexOf(key)
    return `${esc(l.slice(0, k))}<em>${esc(key)}</em>${esc(l.slice(k + key.length))}`
  })
}

// 2026-12-08 결영 두 번째: "사진·글씨 크기와 위치·분위기가 별로" → 레퍼런스처럼
// 사진을 따뜻하고 밝게, 둘째 줄이 폭을 꽉 채우게 크게, 첫 줄은 조금 작게
// 세 번째: "뒷 배경 좀 흐리게, 글자는 가운데 중간정렬" · 네 번째: "외곽선을 좀 키워봐" → "너무 굵어" → "더 얇게" · "자간도 좀 줄여봐"
function html(lines, key, photo, { w, h }) {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>
@font-face{font-family:BM;src:url("${pathToFileURL(FONT).href}")}
html,body{margin:0}
body{width:${w}px;height:${h}px;overflow:hidden;position:relative}
.p{position:absolute;inset:-${Math.round(w * 0.03)}px;background:url("${pathToFileURL(photo).href}") center 30%/cover;
 filter:blur(${(w * 0.006).toFixed(1)}px) brightness(1.05) saturate(1.08) sepia(.14) contrast(.97)}
.v{position:absolute;inset:0;background:rgba(40,25,15,.16)}
.t{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;
 text-align:center;font-family:BM,serif;color:#fff;line-height:1.08;letter-spacing:-0.07em}
.l{white-space:nowrap;paint-order:stroke fill}
em{font-style:normal;color:${PINK}}
</style></head><body><div class="p"></div><div class="v"></div>
<div class="t" id="t">${marked(lines, key).map((l) => `<span class="l">${l}</span>`).join('')}</div>
<script>
document.fonts.load('80px BM').then(() => {
  const L = [...document.querySelectorAll('.l')]
  const W = ${w} * 0.94
  // 마지막 줄이 주인공 — 크게, 위 줄은 그보다 작게
  const max = L.map((_, i) => (i === L.length - 1 ? ${h} * 0.26 : ${h} * 0.17))
  L.forEach((l, i) => {
    let fs = max[i]
    const set = () => {
      l.style.fontSize = fs + 'px'
      l.style.webkitTextStroke = Math.max(3, fs * 0.085) + 'px #1c1c1c'
      l.style.filter = 'drop-shadow(0 ' + (fs * 0.04) + 'px ' + (fs * 0.07) + 'px rgba(0,0,0,.4))'
    }
    set()
    while (l.offsetWidth > W && fs > 14) { fs -= 1; set() }
  })
  // 위 줄이 마지막 줄보다 커지지 않게
  const last = parseFloat(L[L.length - 1].style.fontSize)
  L.slice(0, -1).forEach((l) => {
    const fs = Math.min(parseFloat(l.style.fontSize), last * 0.8)
    l.style.fontSize = fs + 'px'
    l.style.webkitTextStroke = Math.max(3, fs * 0.085) + 'px #1c1c1c'
  })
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
    `--window-size=${size.w},${size.h}`, `--user-data-dir=${path.join(S, '.cache/chrome-tmp')}`,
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
      const lines = linesOf(c)
      const key = CONF.keys[c.id]
      shoot(path.join(OG, `${c.id}.jpg`), lines, key, p, 'og')
      shoot(path.join(THUMBS, `column-${c.id}.jpg`), lines, key, p, 'card')
      process.stdout.write(c.id + ' ')
    }
  }
  if (!arg || arg === 'shares') {
    for (const [slug, s] of Object.entries(CONF.shares)) {
      const p = await photoFile(s.photo)
      shoot(path.join(THUMBS, `${slug}.jpg`), s.lines, s.key, p, 'card')
      process.stdout.write(slug + ' ')
    }
  }
  console.log('done')
}
main().catch((e) => {
  console.error(e.message)
  process.exit(1)
})
