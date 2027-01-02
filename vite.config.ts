// 테스트 설정은 vitest.config.ts에 따로 있다 (여기 두면 rollup 타입과 충돌한다)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createServer, defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { columnJsonLd, pageUrl, sitemapXml } from './src/lib/seoPages'

/**
 * moabuli.com/news 링크 미리보기 (2026-10-06).
 * 카톡은 링크 화면의 글을 읽지 않고 index.html의 og 태그만 본다. 앱은 화면이 하나(index.html)라
 * 뉴스 링크도 앱 카드로 떴다. 빌드할 때 og 태그만 바꾼 news/index.html을 하나 더 만든다.
 * 열면 앱이 그대로 뜨고, pathToHash가 /news → /#/news로 옮긴다.
 * 금테크 정리(moabuli.com/gold)도 같은 방식 (2026-10-24).
 */
interface OgPage {
  /** 폴더 이름 = 주소 */
  dir: string
  title: string
  description: string
  image: string
  /** 글 한 편이면 article + 쓴 날 (어피티처럼, 2026-12-01) */
  published?: string
  /** 검색 결과에 나올 제목·설명 — 없으면 title·description. 카톡 카드는 늘 title·description이다 (2027-01-02) */
  seo?: { title: string; desc: string }
  /** 검색엔진용 글 정보(JSON-LD) */
  jsonLd?: string
  /** 본문까지 미리 그려 둘 때의 앱 주소 (src/prerender.tsx, src/App.tsx PRERENDERED와 짝) */
  render?: string
}

const HOME_IMAGE = 'https://moabuli.com/og-image.png?v=2'

const OG_PAGES: OgPage[] = [
  {
    dir: 'news',
    title: '모아불리 오늘의 경제',
    description: '톡방에 올린 경제 뉴스와 증시 정리를 날짜별로 모아 봐요.',
    // 2026-12-01 자료 나눔과 같은 핑크 카드로 (결영: "썸네일이 좀 아쉽다")
    image: 'https://moabuli.com/og-news.png?v=3',
  },
  {
    // 자료 나눔 목록 — 톡방 공지에 거는 링크 (2026-12-01, 전엔 앱 기본 카드로 떴다)
    dir: 'share',
    title: '모아불리 MONEY NOTE',
    description:
      '카페 칼럼, 매일 오늘의 경제, 우리집 숫자로 계산하는 계산기까지 한곳에 모았어요.',
    image: 'https://moabuli.com/og-share.png?v=3',
  },
  {
    dir: 'column',
    title: '모아불리 칼럼',
    description: '부동산·주식·돈 공부 칼럼을 한곳에 모았어요.',
    image: 'https://moabuli.com/og-share.png?v=3',
  },
  {
    dir: 'gold',
    title: '모아불리 금테크 정리',
    description:
      '금 처음 산다면, 수수료부터 보세요. 100만 원어치 사고팔면 얼마 떼이는지 비교했어요.',
    image: 'https://moabuli.com/og-gold.png?v=2',
  },
  {
    dir: 'coupang',
    title: '모아불리 쿠팡 꿀팁',
    description: '쿠팡에서 쓴 돈, 돌려받는 3가지. 최저가 알림부터 결제금액 2% 현금까지 정리했어요.',
    image: 'https://moabuli.com/og-coupang.png?v=2',
  },
  {
    dir: 'values',
    title: '모아불리 · 부부 재테크 가치관 체크리스트 50',
    description: '아내·남편이 각자 1~5점 매기고, 우리 부부 궁합과 생각이 먼 것부터 확인해 보세요. 소비·저축·통장·부수입·투자·대출까지 50가지.',
    image: 'https://moabuli.com/og-values.png?v=3',
  },
  {
    dir: 'year-review',
    title: '부부 연말회고 · 2027년 계획까지 한 번에',
    description: '각자 폰에서 질문 4개를 적고, 둘 다 적으면 같이 봐요.',
    image: 'https://moabuli.com/og-year-review.png?v=1',
  },
  {
    dir: 'happy-house',
    title: '모아불리 · 행복주택 소득 계산기',
    description: '한 달 소득을 넣으면 SH 2026년 3차 모집 소득 기준에 드는지 바로 나와요.',
    image: 'https://moabuli.com/og-happy-house.png?v=1',
  },
  {
    dir: 'japan-bag',
    title: '모아불리 · 일본 쇼핑 계산기',
    description: '환급과 입국 세금까지 넣어서 실제로 아끼는 돈을 계산해요.',
    image: 'https://moabuli.com/og-japan-bag.png?v=1',
  },
  {
    dir: 'jeonse',
    title: '모아불리 · 전세 vs 월세 계산기',
    description: '숫자 네 개만 넣으면 월세가 얼마보다 싸야 이득인지 바로 나와요.',
    image: 'https://moabuli.com/og-jeonse.png?v=1',
  },
  {
    dir: 'auto',
    title: '모아불리 · 애 보면서 만든 콘텐츠 자동화 구조',
    description: '새벽에 한 줄 보내고 자면 아침에 릴스 초안이 와 있어요. 결영이네가 육아하면서 실제로 돌리는 구조와 AI 자동화반 신청서.',
    image: 'https://moabuli.com/og-auto.png?v=2',
  },
  {
    dir: 'survey',
    title: '모아불리 앱테크 · 커피값, AI 비서가 벌어와요',
    description: '기프티콘 주는 설문을 하루 2번 AI가 찾아서 대신 응모해요. 결영이네가 실제로 쓰는 명령어를 그대로 복사해 가세요.',
    image: 'https://moabuli.com/og-survey.png?v=2',
  },
  {
    dir: 'cofix',
    title: '코픽스 오르면, 우리집 이자는 얼마 더?',
    description: '남은 대출금과 금리만 넣으면 다음 금리변경일부터 한 달에 더 내는 이자를 바로 계산해요.',
    image: 'https://moabuli.com/og-cofix.png?v=2',
  },
  {
    dir: 'meals',
    title: '모아불리 · 겨울 제철 집밥 4주 식단 달력',
    description: '12월에 쓴 4주 식단, 직접 조리 32끼. 날짜를 누르면 그날 식단·레시피, 월·목 장보기 8회차 리스트까지.',
    image: 'https://moabuli.com/og-image.png?v=1',
  },
  {
    dir: 'moraxella',
    title: '모아불리 · 모락셀라균 세탁세제 6종 비교',
    description: '수건 꿉꿉한 냄새의 원인 모락셀라균. 세제 6종을 개당·100ml당 단가와 향료·보존제로 비교했어요.',
    image: 'https://moabuli.com/og-coupang.png?v=2',
  },
  {
    dir: 'toothpaste',
    title: '모아불리 · 무불소 아기치약 10종 비교',
    description: '어린이집에 보낼 치약 10종을 성분·뚜껑·10g당 가격으로 비교했어요. 어린이집 양치 파우치 3종과 비교표 PDF까지.',
    image: 'https://moabuli.com/og-toothpaste.png?v=2',
  },
  {
    dir: 'recipes',
    title: '모아불리 집밥 · 3살 아기 집 일주일 10만원 식단',
    description: '우리집 식비 기준만 정하면 메인·서브·국 한 상과 3일 장보기 목록을 짜 드려요. 아기 식판·제철 달력까지.',
    image: 'https://moabuli.com/og-recipes.png?v=3',
  },
  // ── 2027-01-02 검색 개선: 아래는 홈 제목을 그대로 쓰고 있어서 홈의 복사본처럼 보였다 ──
  {
    dir: 'leave',
    title: '육아휴직하면 매달 얼마 남을까? 육아휴직 생활비 계산기',
    description: '우리집 월급과 생활비를 넣으면 휴직 기간 한 달 살림을 미리 계산해요. 가입 없이 바로 써요.',
    image: 'https://moabuli.com/og-leave.png?v=1',
  },
  {
    dir: 'gift-guide',
    title: '아이 통장 증여 신고 방법, 한도부터 홈택스 순서까지',
    description: '얼마까지 세금이 없는지, 0원이어도 왜 신고하는지, 증여계약서 쓰는 법과 홈택스 신고 순서를 정리했어요.',
    image: 'https://moabuli.com/og-gift-guide.png?v=1',
  },
  {
    dir: 'child-benefit',
    title: '부모급여·아동수당 계산기, 앞으로 몇 달 더 받을까',
    description: '아이 생일만 넣으면 남은 달과 앞으로 받을 금액을 계산해요.',
    image: 'https://moabuli.com/og-child-benefit.png?v=1',
  },
  {
    dir: 'qna',
    title: '돈 고민 묻고 답하기 · 부부 돈관리와 내집마련',
    description: '통장 합치기, 생활비, 내집마련, 연말정산까지 자주 묻는 것을 모았어요. 질문을 남기면 결영이네가 답해요.',
    image: HOME_IMAGE,
  },
  {
    dir: 'calc/home-loan',
    title: '우리 조건에 맞는 내집마련 대출 찾기 · 신생아 특례·디딤돌·보금자리론',
    description: '소득과 집값을 넣고 신생아 특례, 디딤돌, 보금자리론을 한 번에 비교해요.',
    image: 'https://moabuli.com/og-home-loan.png?v=1',
  },
  {
    dir: 'calc/home-cost',
    title: '집 살 때 드는 비용 계산기 · 취득세·중개수수료·이사비',
    description: '집값 말고 잔금날 더 드는 돈을 미리 계산해요.',
    image: 'https://moabuli.com/og-home-cost.png?v=1',
  },
  {
    dir: 'calc/loan',
    title: '대출 이자 계산기 · 매달 갚는 돈과 총이자',
    description: '대출금과 금리를 넣으면 매달 갚는 돈, 다 갚을 때까지 이자, 금리가 1%p 오를 때를 계산해요.',
    image: HOME_IMAGE,
  },
  {
    dir: 'calc/retire',
    title: '노후 자금 계산기 · 지금 얼마씩 모아야 할까',
    description: '지금 모으는 돈으로 노후에 얼마 쓸 수 있는지, 원하는 생활비면 얼마를 모아야 하는지 계산해요.',
    image: HOME_IMAGE,
  },
  {
    dir: 'year-end-tax',
    title: '맞벌이 연말정산 카드, 누구 카드로 쓸까',
    description: '부부 두 사람의 연봉과 카드 사용액으로 누구 카드를 쓰는 게 나은지 비교해요.',
    image: HOME_IMAGE,
  },
  {
    dir: 'consult',
    title: '결영이네 내집마련 1:1 상담',
    description: '우리 예산으로 어떤 집을 살 수 있을지 결영이네와 같이 봐요.',
    image: HOME_IMAGE,
  },
  {
    dir: 'story',
    title: '원팀 프로젝트 이야기 · 앞 기수 부부들은 이렇게 했어요',
    description: '부부가 한 팀으로 돈관리를 시작한 이야기를 모았어요.',
    image: HOME_IMAGE,
  },
]

// 결영이네 칼럼(카페 글 옮김, 2026-12-01) — moabuli.com/column/<카페 글 번호> 미리보기. 그림은 카페 표지
const COLUMN_INDEX = join(process.cwd(), 'src/lib/columns.json')
const ogText = (t: string) =>
  t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '“').replace(/\$/g, '＄')
for (const c of existsSync(COLUMN_INDEX)
  ? (JSON.parse(readFileSync(COLUMN_INDEX, 'utf-8')) as {
      id: number
      title: string
      sub: string
      date: string
      cover?: string
      board: string
      writer: string
    }[])
  : []) {
  const file = join(process.cwd(), 'public/columns', `${c.id}.json`)
  const body = existsSync(file)
    ? (JSON.parse(readFileSync(file, 'utf-8')) as {
        seo?: { title: string; desc: string }
        faq?: { q: string; a: string }[]
      })
    : {}
  const image = `https://moabuli.com/og/column/${c.id}.jpg?v=5`
  OG_PAGES.push({
    dir: `column/${c.id}`,
    // 어피티처럼 제목은 글 제목만 — 사이트 이름(결영이네)은 og:site_name 으로 (2026-12-01)
    title: ogText(c.title),
    description: ogText(c.sub),
    // 칼럼마다 사진 + 짧은 한 줄 제목 (public/og/column/<id>.jpg, 2026-12-08 결영 확정: 페이퍼로지 · 파란 단어)
    image,
    published: c.date,
    seo: { title: ogText(`${body.seo?.title ?? c.title} | 모아불리`), desc: ogText(body.seo?.desc ?? c.sub) },
    jsonLd: columnJsonLd({ ...c, desc: body.seo?.desc ?? c.sub, image, faq: body.faq }),
    render: `/column/${c.id}`,
  })
}

/** 본문까지 미리 그려 둘 자료 — 로그인 없이 열리고, 들어온 사람과 상관없이 첫 화면이 같은 것(휴직 계산기는 보낸 사람 숫자로 열려서 뺐다) */
const RENDER: Record<string, string> = {
  column: '/share?t=칼럼', // 칼럼 82편 링크가 다 있는 목록
  share: '/share',
  ...Object.fromEntries(
    ['qna', 'gift-guide', 'child-benefit', 'jeonse', 'gold', 'coupang', 'toothpaste', 'moraxella', 'happy-house', 'japan-bag'].map((d) => [d, `/${d}`]),
  ),
}
for (const p of OG_PAGES) p.render ??= RENDER[p.dir]

/** 자료 목록에서 숨긴 것(lib/shares.ts HIDE_MONEYGRAB)은 검색에도 따로 알리지 않는다 */
const NOT_IN_SITEMAP = new Set(['cofix'])
/** 앱 화면이 아니라 따로 만든 페이지 (public/) */
const STATIC_PAGES = ['oneteam', 'book', 'guide']

function ogHtml(html: string, page: OgPage): string {
  const url = pageUrl(page.dir)
  const set = (attr: string, key: string, value: string) => {
    const re = new RegExp(`(<meta ${attr}="${key}" content=")[^"]*(")`)
    if (!re.test(html)) throw new Error(`index.html에 ${key} 태그가 없어요`)
    html = html.replace(re, `$1${value}$2`)
  }
  set('property', 'og:title', page.title)
  set('property', 'og:description', page.description)
  set('property', 'og:image', page.image)
  set('property', 'og:url', url)
  set('name', 'description', page.seo?.desc ?? page.description)
  set('name', 'twitter:title', page.title)
  set('name', 'twitter:description', page.description)
  set('name', 'twitter:image', page.image)
  // 링크 카드 아래 작은 이름 — 앱 첫 화면 말고는 '결영이네' (어피티의 'UPPITY 어피티'처럼, 2026-12-01)
  set('property', 'og:site_name', '모아불리')
  if (page.published) {
    set('property', 'og:type', 'article')
    html = html.replace(
      /(<meta property="og:type" content="article" \/>)/,
      `$1\n    <meta property="article:published_time" content="${page.published}T07:00:00+09:00" />`,
    )
  }
  html = html.replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${url}$2`)
  if (page.jsonLd) html = html.replace('</head>', () => `  ${page.jsonLd}\n  </head>`)
  return html.replace(/<title>[^<]*<\/title>/, `<title>${page.seo?.title ?? page.title}</title>`)
}

/** 화면을 미리 그리는 도구 — 앱과 같은 코드로 그려서, 앱이 이어받을 때 모양이 안 바뀐다 */
async function renderer(mode: string) {
  const server = await createServer({
    configFile: false,
    mode,
    logLevel: 'error',
    appType: 'custom',
    plugins: [react()],
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    // react-router-dom은 react-router를 그대로 다시 내보내는 껍데기인데, 노드에선 옛 방식(CJS) 파일이 잡혀 이름을 못 찾는다
    resolve: {
      alias: { 'react-router-dom': join(process.cwd(), 'node_modules/react-router/dist/production/index.mjs') },
    },
  })
  const { prerender } = (await server.ssrLoadModule('/src/prerender.tsx')) as {
    prerender: (path: string, body?: unknown) => Promise<string>
  }
  return { prerender, close: () => server.close() }
}

const ROOT = '<div id="root"></div>'

function ogPages(): Plugin {
  let outDir = 'dist'
  let mode = 'production'
  return {
    name: 'og-pages',
    apply: 'build',
    configResolved(c) {
      outDir = c.build.outDir
      mode = c.mode
    },
    async closeBundle() {
      const html = readFileSync(join(outDir, 'index.html'), 'utf-8')
      if (!html.includes(ROOT)) throw new Error('index.html에 빈 root 칸이 없어요')
      const r = await renderer(mode)
      try {
        for (const page of OG_PAGES) {
          let out = ogHtml(html, page)
          if (page.render) {
            const id = /^column\/(\d+)$/.exec(page.dir)?.[1]
            const body: unknown = id && JSON.parse(readFileSync(join(process.cwd(), 'public/columns', `${id}.json`), 'utf-8'))
            const shown = await r.prerender(page.render, body || undefined)
            out = out.replace(ROOT, () => `<div id="root" data-page="/${page.dir}">${shown}</div>`)
          }
          mkdirSync(join(outDir, page.dir), { recursive: true })
          writeFileSync(join(outDir, page.dir, 'index.html'), out)
        }
      } finally {
        await r.close()
      }
      writeFileSync(
        join(outDir, 'sitemap.xml'),
        sitemapXml([
          { dir: '' },
          ...STATIC_PAGES.map((dir) => ({ dir })),
          ...OG_PAGES.filter((p) => !NOT_IN_SITEMAP.has(p.dir)).map((p) => ({ dir: p.dir, date: p.published })),
        ]),
      )
      // 칼럼 목록 — 화면을 앱에 담은 아이폰 앱이 새 칼럼을 여기서 받아 간다 (lib/columnsLive.ts, 2026-12-21)
      if (existsSync(COLUMN_INDEX)) {
        mkdirSync(join(outDir, 'columns'), { recursive: true })
        writeFileSync(join(outDir, 'columns', 'index.json'), readFileSync(COLUMN_INDEX, 'utf-8'))
      }
    },
  }
}

// https://vitejs.dev/config/
export default defineConfig({
  // 커스텀 도메인 루트(moabuli.com/)에서 서비스한다.
  // 예전 기본값은 GitHub Pages용 '/gypz-ledger/'였는데, 그 배포는 더 이상 없고
  // 호스팅을 옮길 때마다 경로가 깨져서 기본값을 '/'로 바꿨다.
  base: process.env.VITE_BASE ?? '/',
  plugins: [react(), ogPages()],
  build: {
    // 옛 폰에서도 뜨게 (2026-11-27 제보: 카톡에서도 바깥 브라우저에서도 화면이 안 떴다).
    // 기본값(크롬 87·사파리 14)은 ?. ?? 문법을 그대로 둬서, 업데이트가 멈춘 안드로이드(크롬·웹뷰 79 이하)·iOS 13에서
    // 앱 파일 전체가 문법 오류로 멈췄다. 옛 문법으로 바꿔 내보내고, 없는 함수는 public/compat.js가 채운다.
    target: ['es2019', 'chrome70', 'safari12.1', 'firefox68', 'edge79'],
    rollupOptions: {
      output: {
        // 작은 조각을 억지로 합치면(experimentalMinChunkSize) 그래프 파일이 자료·칼럼 화면에도 딸려 와서 쓰지 않는다 (2027-01-02에 재 봄)
        manualChunks(id: string) {
          // 화면을 나눠 받는 도우미가 그래프 파일에 섞이면, 그래프가 없는 첫 화면도 그래프 파일(109KB)을 받는다
          if (id.includes('vite/preload-helper') || id.includes('commonjsHelpers')) return 'react'
          if (/node_modules\/(react|react-dom|scheduler|react-router|react-router-dom|@remix-run\/router)\//.test(id))
            return 'react'
          if (id.includes('node_modules/lucide-react/')) return 'icons'
          if (/node_modules\/(recharts|recharts-scale|victory-vendor|d3-[a-z]+|lodash|react-smooth|decimal\.js-light)\//.test(id))
            return 'charts'
        },
      },
    },
  },
})
