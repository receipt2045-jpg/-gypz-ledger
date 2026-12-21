/**
 * 칼럼 목록을 moabuli.com에서 받아 오기 (2026-12-21 결영 "칼럼 목록 moabuli.com에서 받아오게 해줘").
 *
 * 아이폰 앱은 화면 파일을 앱 안에 담아서, 칼럼 목록(columns.json)도 앱을 만든 날 것으로 굳는다.
 * 그래서 앱을 낸 뒤에 올린 칼럼이 목록에 안 보였다. 앱에 담긴 화면일 때만
 *  - 지난번에 받아 둔 목록을 먼저 더하고(인터넷이 없어도 보이게)
 *  - moabuli.com/columns/index.json(빌드 때 columns.json을 그대로 올린 파일)을 받아 새 칼럼을 더한다.
 * 웹과 지금 안드로이드 앱은 화면을 moabuli.com에서 불러오니 원래 최신이다 — 아무것도 하지 않는다.
 * 본문·썸네일은 원래 moabuli.com에서 받는다(siteFile).
 */
import { create } from 'zustand'
import { COLUMNS, COLUMN_SHARES, columnShare, type ColumnMeta } from './columns'
import { SHARES } from './shares'
import { bundledApp, siteFile } from './site'

const CACHE = 'moabuli:columns-index'

/** 목록이 바뀔 때마다 v가 오른다 — 칼럼 목록을 그리는 화면이 다시 그리게. ready = 받아 오기가 끝났는지 */
export const useColumnsLive = create<{ v: number; ready: boolean }>(() => ({ v: 0, ready: true }))

function valid(x: unknown): x is ColumnMeta {
  const c = x as ColumnMeta
  return (
    !!c &&
    Number.isInteger(c.id) &&
    typeof c.title === 'string' &&
    typeof c.date === 'string' &&
    Array.isArray(c.coverText)
  )
}

/** 받은 목록을 앱 목록에 합친다 — 없던 칼럼은 더하고, 있던 칼럼은 제목 등을 고친다. 바뀐 수를 돌려준다 */
export function mergeColumns(list: unknown): number {
  if (!Array.isArray(list)) return 0
  let changed = 0
  for (const c of list) {
    if (!valid(c)) continue
    const share = columnShare(c)
    const old = COLUMNS.find((x) => x.id === c.id)
    if (old) {
      if (JSON.stringify(old) === JSON.stringify(c)) continue
      Object.assign(old, c)
      const s = COLUMN_SHARES.find((x) => x.slug === share.slug)
      if (s) Object.assign(s, share)
      const s2 = SHARES.find((x) => x.slug === share.slug)
      if (s2 && s2 !== s) Object.assign(s2, share)
    } else {
      COLUMNS.push(c)
      COLUMN_SHARES.push(share)
      SHARES.push(share)
    }
    changed++
  }
  if (changed) useColumnsLive.setState((s) => ({ v: s.v + 1 }))
  return changed
}

/** moabuli.com에서 목록을 받아 합친다 */
export async function refreshColumns(): Promise<number> {
  try {
    const res = await fetch(siteFile('/columns/index.json'), { cache: 'no-cache' })
    if (!res.ok) return 0
    const list: unknown = await res.json()
    if (!Array.isArray(list)) return 0
    try {
      localStorage.setItem(CACHE, JSON.stringify(list))
    } catch {
      /* 저장 못 해도 이번에는 보인다 */
    }
    return mergeColumns(list)
  } catch {
    return 0 // 인터넷이 없으면 앱에 담긴 목록과 지난번 목록으로
  } finally {
    useColumnsLive.setState({ ready: true })
  }
}

let started = false

/** 앱을 열 때 한 번 — 앱에 담긴 화면일 때만 */
export function startColumnsLive(): void {
  if (started || !bundledApp()) return
  started = true
  try {
    const saved = localStorage.getItem(CACHE)
    if (saved) mergeColumns(JSON.parse(saved))
  } catch {
    /* 저장본이 깨졌으면 받아 온 것으로 */
  }
  useColumnsLive.setState({ ready: false })
  void refreshColumns()
}
