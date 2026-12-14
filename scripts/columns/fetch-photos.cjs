// 칼럼 본문 사진 받기 (2026-12-14) — GitHub column-publish에서만 돈다.
// 클라우드 Claude는 노션 사진을 못 받아서(로그인 필요) 받을 목록만 남긴다:
//   public/columns/img/<번호>/_fetch.json = [{ "file": "1.jpg", "notion": "<노션 사진 블록 id>" },
//                                            { "file": "2.jpg", "unsplash": "photo-…" }]
// 여기서 사진을 받아 1200px·jpg로 줄이고(위치 정보 같은 메타데이터는 지움) 목록 파일은 지운다.
// 노션 사진은 NOTION_TOKEN(노션 연결 「모아불리 칼럼」 열쇠)으로 받는다.
const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFileSync } = require('child_process')

const ROOT = path.join(__dirname, '../..')
const IMG = path.join(ROOT, 'public/columns/img')
const MAX_BYTES = 20 * 1024 * 1024
const FILE_RE = /^\d{1,2}\.jpg$/
const BLOCK_RE = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i
const UNSPLASH_RE = /^photo-[A-Za-z0-9-]+$/

async function download(url, headers = {}) {
  if (!url.startsWith('https://')) throw new Error(`https 주소가 아니에요: ${url.slice(0, 60)}`)
  const res = await fetch(url, { headers, redirect: 'follow' })
  if (!res.ok) throw new Error(`사진을 못 받았어요 (${res.status})`)
  const type = res.headers.get('content-type') || ''
  if (!type.startsWith('image/')) throw new Error(`사진 파일이 아니에요 (${type || '종류 모름'})`)
  const len = Number(res.headers.get('content-length') || 0)
  if (len > MAX_BYTES) throw new Error('사진이 너무 커요 (20MB 넘음)')
  const buf = Buffer.from(await res.arrayBuffer())
  if (buf.length > MAX_BYTES) throw new Error('사진이 너무 커요 (20MB 넘음)')
  return buf
}

async function notionUrl(blockId) {
  const token = process.env.NOTION_TOKEN
  if (!token) throw new Error('NOTION_TOKEN이 없어요 (GitHub 저장소 Secrets에 넣어야 해요)')
  const res = await fetch(`https://api.notion.com/v1/blocks/${blockId}`, {
    headers: { Authorization: `Bearer ${token}`, 'Notion-Version': '2022-06-28' },
  })
  if (!res.ok)
    throw new Error(
      `노션 사진 블록을 못 읽었어요 (${res.status}) — 원고함에 연결을 추가했는지 확인`,
    )
  const b = await res.json()
  if (b.type !== 'image') throw new Error(`사진 블록이 아니에요 (${b.type})`)
  const img = b.image
  const url = img.type === 'external' ? img.external?.url : img.file?.url
  if (!url) throw new Error('노션 사진 주소가 비어 있어요')
  return url
}

function shrink(buf, out) {
  const tmp = path.join(os.tmpdir(), `col-photo-${process.pid}-${Date.now()}`)
  fs.writeFileSync(tmp, buf)
  try {
    // -auto-orient: 폰 사진 돌아감 바로잡기 · -strip: 위치·기기 정보 지우기 · 첫 장만([0], gif·heic 여러 장 대비)
    execFileSync('convert', [
      `${tmp}[0]`,
      '-auto-orient',
      '-resize',
      '1200x1200>',
      '-strip',
      '-background',
      'white',
      '-flatten',
      '-quality',
      '82',
      `jpg:${out}`,
    ])
  } finally {
    fs.rmSync(tmp, { force: true })
  }
}

async function main() {
  if (!fs.existsSync(IMG)) return console.log('받을 사진 없음')
  const lists = fs
    .readdirSync(IMG)
    .filter((d) => /^\d+$/.test(d) && fs.existsSync(path.join(IMG, d, '_fetch.json')))
  if (!lists.length) return console.log('받을 사진 없음')
  let failed = 0
  for (const id of lists) {
    const dir = path.join(IMG, id)
    const items = JSON.parse(fs.readFileSync(path.join(dir, '_fetch.json'), 'utf8'))
    let bad = 0
    for (const it of items) {
      const label = `칼럼 ${id} / ${it.file}`
      try {
        if (!FILE_RE.test(it.file || '')) throw new Error('파일 이름은 1.jpg처럼 숫자.jpg')
        let buf
        if (it.notion) {
          if (!BLOCK_RE.test(it.notion)) throw new Error('노션 블록 id 모양이 아니에요')
          buf = await download(await notionUrl(it.notion))
        } else if (it.unsplash) {
          if (!UNSPLASH_RE.test(it.unsplash)) throw new Error('Unsplash 사진 id 모양이 아니에요')
          buf = await download(
            `https://images.unsplash.com/${it.unsplash}?w=1600&q=80&fm=jpg&fit=max`,
          )
        } else throw new Error('notion 또는 unsplash 중 하나가 있어야 해요')
        shrink(buf, path.join(dir, it.file))
        console.log(`받음: ${label}`)
      } catch (e) {
        bad++
        console.error(`::error::${label}: ${e.message}`)
      }
    }
    if (!bad) fs.rmSync(path.join(dir, '_fetch.json'))
    failed += bad
  }
  if (failed) process.exit(1)
}

main().catch((e) => {
  console.error(`::error::${e.message}`)
  process.exit(1)
})
