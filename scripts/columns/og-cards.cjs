// 칼럼마다 다른 링크 미리보기 그림 (2026-12-01) — 제목·게시판·그림이 들어간 1200x630
const fs = require('fs')
const path = require('path')
const { execFileSync } = require('child_process')
const { pathToFileURL } = require('url')

const S = __dirname
const REPO = path.resolve(__dirname, '../..')
const OUT = path.join(REPO, 'public/og/column')
fs.mkdirSync(OUT, { recursive: true })
const TMP = path.join(S, '.cache/colog')
fs.mkdirSync(TMP, { recursive: true })

const ARTS = JSON.parse(fs.readFileSync(path.join(S, 'arts.json'), 'utf8'))
// 제목 주제로 그림 고르기 — 앞에서부터 처음 맞는 것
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
const BOARD_ART = { 부동산: 'house', 주식: 'chart', '부자 마인드': 'coin', 절약: 'piggy', 부수입: 'money' }
const artFor = (c) => (TOPIC.find(([re]) => re.test(c.title)) || [null, BOARD_ART[c.board] || 'star'])[1]

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
function splitTitle(t) {
  // "본 제목 (덧붙인 설명)" / "본 제목｜설명" → 크게·작게
  let m = t.match(/^(.+?)\s*[(（](.+)[)）]\s*$/)
  if (m && m[1].length >= 6) return [m[1].trim(), m[2].trim()]
  m = t.match(/^(.+?)\s*[｜|]\s*(.+)$/)
  if (m) return [m[1].trim(), m[2].trim()]
  m = t.match(/^(.+?)\s+-\s*(.+)$/)
  if (m) return [m[1].trim(), m[2].trim()]
  return [t, '']
}
let TONE = {}
const tone = (id) => TONE[id]

// 결영 PC는 설치된 Pretendard, GitHub(칼럼 자동 올리기)는 OG_FONT_DIR로 받아 둔 글꼴
const FONT = pathToFileURL(
  process.env.OG_FONT_DIR || 'C:/Users/recei/AppData/Local/Microsoft/Windows/Fonts',
).href
function html(c) {
  if (!ARTS[artFor(c)]) throw new Error('art ' + artFor(c))
  const [main, sub] = splitTitle(c.title)
  const navy = tone(c.id) === 'navy'
  const size = main.length > 30 ? 54 : main.length > 20 ? 62 : 72
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>
@font-face{font-family:P;src:url("${FONT}/Pretendard-ExtraBold.otf");font-weight:800}
@font-face{font-family:P;src:url("${FONT}/Pretendard-Bold.otf");font-weight:700}
@font-face{font-family:P;src:url("${FONT}/Pretendard-SemiBold.otf");font-weight:600}
html,body{margin:0}
body{width:1200px;height:630px;overflow:hidden;font-family:P,'Malgun Gothic',sans-serif;position:relative;
 background:${navy ? '#24345C' : '#FCE6EE'};
 background-image:radial-gradient(${navy ? 'rgba(255,255,255,.12)' : 'rgba(214,90,130,.16)'} 2.4px,transparent 2.8px);background-size:30px 30px}
.k{position:absolute;left:80px;top:78px;display:flex;gap:12px;align-items:center}
.tag{font-size:26px;font-weight:700;padding:8px 18px;border-radius:999px;background:${navy ? '#FCE6EE' : '#24345C'};color:${navy ? '#24345C' : '#fff'}}
.by{font-size:28px;font-weight:800;color:${navy ? '#9EC3FF' : '#3182F6'}}
.t{position:absolute;left:80px;top:160px;width:700px;font-size:${size}px;font-weight:800;line-height:1.28;letter-spacing:-2px;
 color:${navy ? '#fff' : '#191F28'};word-break:keep-all;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
.s{position:absolute;left:80px;bottom:78px;width:700px;font-size:27px;font-weight:600;color:${navy ? 'rgba(255,255,255,.78)' : '#4E5968'};
 word-break:keep-all;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.a{position:absolute;right:84px;top:50%;transform:translateY(-50%) rotate(-3deg);width:300px;height:300px;border-radius:56px;
 background:#fff;display:flex;align-items:center;justify-content:center;box-shadow:0 12px 0 ${navy ? 'rgba(0,0,0,.25)' : 'rgba(214,90,130,.2)'}}
.a svg{width:230px;height:230px}
</style></head><body>
<div class="k"><span class="tag">${esc(c.board)}</span><span class="by">결영이네 칼럼</span></div>
<div class="t">${esc(main)}</div>
<div class="s">${esc(sub || c.sub)}</div>
<div class="a">${ARTS[artFor(c)]}</div>
</body></html>`
}

const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const cols = JSON.parse(fs.readFileSync(path.join(REPO, 'src/lib/columns.json'), 'utf8'))
cols.forEach((c, i) => (TONE[c.id] = i % 2 ? 'navy' : 'pink'))
const only = process.argv[2] ? process.argv[2].split(',').map(Number) : null
for (const c of cols) {
  if (only && !only.includes(c.id)) continue
  const f = path.join(TMP, `${c.id}.html`)
  fs.writeFileSync(f, html(c))
  execFileSync(CHROME, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files',
    ...(process.platform === 'linux' ? ['--no-sandbox'] : []),
    '--force-device-scale-factor=1', '--window-size=1200,630', `--user-data-dir=${path.join(S, '.cache/chrome-tmp')}`,
    `--screenshot=${path.join(OUT, `${c.id}.png`)}`, pathToFileURL(f).href,
  ], { stdio: 'ignore' })
  process.stdout.write(c.id + ' ')
}
console.log('done')
const dist = {}; cols.forEach((c) => (dist[artFor(c)] = (dist[artFor(c)] || 0) + 1)); console.log(dist)
