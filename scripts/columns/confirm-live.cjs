// 칼럼이 moabuli.com에 진짜로 뜬 걸 확인한 뒤에만 노션 원고함을 '올라감'으로 바꾼다 (2026-12-17).
// GitHub column-publish에서 main에 합친 다음 돈다.
//
// 왜: 전에는 main에 합쳐지자마자 '올라감'+링크를 적었다. 그런데 Cloudflare 빌드가 깨지거나(칼럼 100016)
// 늦게 끝나면 페이지가 아직 없는데 링크가 톡방에 나가고, 카톡이 빈 미리보기를 저장해 버렸다.
//
// 쓰는 법:
//   node scripts/columns/confirm-live.cjs 100016,100017        → 뜰 때까지 기다렸다가 '올라감' (안 뜨면 '확인 필요')
//   node scripts/columns/confirm-live.cjs 100016 --fail "이유"  → 바로 '확인 필요' + 메모
// 노션은 NOTION_TOKEN(노션 연결 「모아불리 칼럼」 열쇠)으로 고친다. 열쇠가 없으면 노션은 건너뛴다.
// 뜬 칼럼은 텔레그램 부부방에도 제목·링크를 보낸다(column-notify). 끄려면 COLUMN_NOTIFY=0.
const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '../..')
const SITE = process.env.CONFIRM_SITE || 'https://moabuli.com' // 시험할 때만 바꾼다
const DATABASE = '43645262f37a8107a4b8f04aff72792b' // 원고함 「칼럼 원고」 표
const WAIT_MIN = Number(process.env.CONFIRM_WAIT_MIN || 25)
const EVERY_SEC = 30
const NOTIFY_URL = 'https://sygmpteafxlrhfbipkep.supabase.co/functions/v1/column-notify'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const nowKst = () =>
  new Date().toLocaleString('ko-KR', {
    timeZone: 'Asia/Seoul',
    dateStyle: 'short',
    timeStyle: 'short',
  })
const unescape = (s) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')

async function get(url) {
  const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}nc=${Date.now()}`, {
    redirect: 'follow',
    headers: { 'cache-control': 'no-cache' },
  })
  return res
}

/** 이 번호 칼럼이 지금 저장소에 있는 그대로 사이트에 떠 있나 */
async function isLive(id) {
  const file = fs.readFileSync(path.join(ROOT, 'public/columns', `${id}.json`), 'utf8')
  const title = JSON.parse(file).title
  const body = await get(`${SITE}/columns/${id}.json`)
  if (!body.ok || !(body.headers.get('content-type') || '').includes('json'))
    return '본문 파일이 아직 없어요'
  // 줄바꿈(윈도·리눅스) 차이는 무시하고 내용으로 비교
  const same = await body
    .text()
    .then((t) => JSON.stringify(JSON.parse(t)) === JSON.stringify(JSON.parse(file)))
    .catch(() => false)
  if (!same) return '본문이 아직 예전 것이에요'
  const page = await get(`${SITE}/column/${id}/`)
  const html = page.ok ? await page.text() : ''
  const og = html.match(/<meta property="og:title" content="([^"]*)"/)
  if (!og || unescape(og[1]) !== title) return '카톡 미리보기 제목이 아직 안 맞아요'
  const img = html.match(/<meta property="og:image" content="([^"]*)"/)
  if (!img) return '카톡 미리보기 그림 주소가 없어요'
  const pic = await get(img[1].replace('https://moabuli.com', SITE))
  if (!pic.ok || !(pic.headers.get('content-type') || '').startsWith('image/'))
    return '카톡 미리보기 그림이 아직 없어요'
  return true
}

async function notion(pathname, method, body) {
  const res = await fetch(`https://api.notion.com/v1/${pathname}`, {
    method,
    headers: {
      Authorization: `Bearer ${process.env.NOTION_TOKEN}`,
      'Notion-Version': '2022-06-28',
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) throw new Error(`노션 ${method} ${pathname.split('/')[0]} 실패 (${res.status})`)
  return res.json()
}

async function mark(id, ok, memo) {
  if (!process.env.NOTION_TOKEN) return console.log(`노션 열쇠가 없어 ${id} 표시는 건너뛰어요`)
  const q = await notion(`databases/${DATABASE}/query`, 'POST', {
    filter: { property: '칼럼 번호', number: { equals: Number(id) } },
  })
  if (!q.results.length) return console.log(`원고함에 ${id}번 줄이 없어요 (직접 올린 칼럼)`)
  for (const row of q.results) {
    const properties = {
      상태: { select: { name: ok ? '올라감' : '확인 필요' } },
      메모: { rich_text: [{ text: { content: memo } }] },
    }
    if (ok) properties['링크'] = { url: `${SITE}/column/${id}` }
    try {
      await notion(`pages/${row.id}`, 'PATCH', { properties })
    } catch (e) {
      // 칼럼은 이미 사이트에 올라갔으니 실패로 끝내지 않는다. 노션 줄은 '올리는 중'에 머문다(링크가 먼저 나가는 일은 없음).
      return console.log(
        `::warning::노션 ${id} 표시를 못 했어요(${e.message}). 노션 연결 「모아불리 칼럼」에 '콘텐츠 업데이트' 기능이 켜져 있는지 확인`,
      )
    }
  }
  console.log(`노션 ${id}: ${ok ? '올라감' : '확인 필요'} — ${memo}`)
}

/** 사이트에 뜬 칼럼 제목·링크를 텔레그램 부부방에 (2026-12-21, supabase/functions/column-notify).
 *  제목은 함수가 사이트에서 직접 읽고, 같은 번호는 한 번만 보낸다. 실패해도 칼럼은 올라갔으니 경고만. */
async function telegram(id) {
  if (process.env.COLUMN_NOTIFY === '0') return
  try {
    const res = await fetch(`${NOTIFY_URL}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: Number(id) }),
    })
    const r = await res.json().catch(() => ({}))
    console.log(`텔레그램 ${id}: ${r.sent ? '보냈어요' : `안 보냄 (${r.why || res.status})`}`)
  } catch (e) {
    console.log(`::warning::텔레그램 ${id} 알림을 못 보냈어요(${e.message})`)
  }
}

async function main() {
  const ids = (process.argv[2] || '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^\d+$/.test(s))
  if (!ids.length) return console.log('확인할 칼럼 없음')
  const failAt = process.argv.indexOf('--fail')
  if (failAt > 0) {
    const why = process.argv[failAt + 1] || '자동 올리기에서 막혔어요'
    for (const id of ids)
      await mark(id, false, `${why} — 사이트에 안 떴으니 링크는 아직 공유하지 마세요 (${nowKst()})`)
    return
  }
  const left = new Set(ids)
  const last = {}
  const until = Date.now() + WAIT_MIN * 60_000
  while (left.size && Date.now() < until) {
    for (const id of [...left]) {
      const r = await isLive(id).catch((e) => e.message)
      if (r === true) {
        left.delete(id)
        console.log(`${id} 사이트에 떴어요`)
        await mark(id, true, `사이트에 뜬 것까지 확인했어요. 이제 링크 공유해도 돼요 (${nowKst()})`)
        await telegram(id)
      } else last[id] = r
    }
    if (left.size) await sleep(EVERY_SEC * 1000)
  }
  for (const id of left) {
    console.log(`::error::칼럼 ${id}이 ${WAIT_MIN}분 안에 사이트에 안 떴어요: ${last[id]}`)
    await mark(
      id,
      false,
      `${WAIT_MIN}분 기다려도 사이트에 안 떴어요(${last[id]}). 링크는 아직 공유하지 마세요 (${nowKst()})`,
    )
  }
  if (left.size) process.exit(1)
}

main().catch((e) => {
  console.error(`::error::${e.message}`)
  process.exit(1)
})
