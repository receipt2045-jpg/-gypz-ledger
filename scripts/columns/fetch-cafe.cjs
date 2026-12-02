// 카페 새 글 받아 오기 (2026-12-02) — node scripts/columns/fetch-cafe.cjs [게시판번호...]
// 게시판(부자 마인드 36 · 절약 37 · 부수입 38 · 주식 39 · 부동산 40)에서 cafe-ids.txt에 없는 글을 찾아
// .cache/cafe/<글 번호>.json으로 받고 cafe-ids.txt에 '글번호:게시판' 한 줄씩 더한다. 공개 글만 읽힌다.
const fs = require('fs')
const path = require('path')
const CLUB = 31360549
const MENUS = process.argv.slice(2).map(Number).filter(Boolean)
const menus = MENUS.length ? MENUS : [36, 37, 38, 39, 40]
const idsFile = path.join(__dirname, 'cafe-ids.txt')
const cache = path.join(__dirname, '.cache/cafe')
fs.mkdirSync(cache, { recursive: true })
const known = new Set(fs.readFileSync(idsFile, 'utf8').split(/\s+/).filter(Boolean).map((x) => Number(x.split(':')[0])))
const UA = { 'user-agent': 'Mozilla/5.0', referer: 'https://cafe.naver.com/' }
;(async () => {
  const added = []
  for (const m of menus) {
    const r = await fetch(`https://apis.naver.com/cafe-web/cafe2/ArticleListV2dot1.json?search.clubid=${CLUB}&search.menuid=${m}&search.page=1&search.perPage=20`, { headers: UA })
    const list = (await r.json()).message?.result?.articleList ?? []
    for (const a of list) {
      if (known.has(a.articleId)) continue
      const res = await fetch(`https://apis.naver.com/cafe-web/cafe-articleapi/v2.1/cafes/${CLUB}/articles/${a.articleId}?useCafeId=true`, { headers: UA })
      fs.writeFileSync(path.join(cache, `${a.articleId}.json`), await res.text())
      fs.appendFileSync(idsFile, `${a.articleId}:${m}\n`)
      added.push(`${a.articleId} ${a.subject}`)
    }
  }
  console.log(added.length ? added.join('\n') : '새 글 없음')
})()
