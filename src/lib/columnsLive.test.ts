import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// 아이폰 앱(화면을 앱에 담은 앱)이 앱을 낸 뒤 올린 칼럼도 목록에 보이게 (2026-12-21)
const bundled = vi.hoisted(() => ({ on: true }))
vi.mock('./site', async (orig) => ({
  ...(await orig<typeof import('./site')>()),
  bundledApp: () => bundled.on,
  siteFile: (p: string) => (bundled.on ? `https://moabuli.com${p}` : p),
}))

const fresh = async () => {
  vi.resetModules()
  const live = await import('./columnsLive')
  const cols = await import('./columns')
  const shares = await import('./shares')
  return { ...live, ...cols, ...shares }
}

const NEW = {
  id: 999001,
  title: '앱을 낸 뒤에 올린 칼럼',
  sub: '한 줄',
  date: '2099-01-01',
  board: '부동산',
  category: '내집마련',
  writer: '머니그랩',
  minutes: 3,
  coverText: ['새 칼럼', '두 줄'],
  source: 'moabuli',
}

beforeEach(() => {
  bundled.on = true
  localStorage.clear()
})
afterEach(() => vi.unstubAllGlobals())

describe('칼럼 목록 moabuli.com에서 받기', () => {
  it('받은 목록의 새 칼럼을 칼럼·자료 목록에 더하고, 같은 걸 또 받으면 두 번 넣지 않는다', async () => {
    const m = await fresh()
    const before = m.COLUMNS.length
    expect(m.mergeColumns([NEW, { nope: 1 }])).toBe(1)
    expect(m.columnOf(999001)?.title).toBe('앱을 낸 뒤에 올린 칼럼')
    expect(m.COLUMN_SHARES.some((s) => s.path === '/column/999001')).toBe(true)
    expect(m.sharesByDate().some((s) => s.path === '/column/999001')).toBe(true)
    expect(m.mergeColumns([NEW])).toBe(0)
    expect(m.COLUMNS.length).toBe(before + 1)
  })

  it('있던 칼럼 제목이 바뀌면 고친다', async () => {
    const m = await fresh()
    const first = { ...m.COLUMNS[0], title: '고친 제목' }
    expect(m.mergeColumns([first])).toBe(1)
    expect(m.columnOf(first.id)?.title).toBe('고친 제목')
    expect(m.COLUMN_SHARES.find((s) => s.path === `/column/${first.id}`)?.title).toBe('고친 제목')
  })

  it('앱을 열면 moabuli.com에서 받아 오고, 받은 목록을 저장해 두었다가 다음에 먼저 보여 준다', async () => {
    const fetchMock = vi.fn(async (_url: string) => new Response(JSON.stringify([NEW])))
    vi.stubGlobal('fetch', fetchMock)
    let m = await fresh()
    m.startColumnsLive()
    expect(m.useColumnsLive.getState().ready).toBe(false)
    await vi.waitFor(() => expect(m.useColumnsLive.getState().ready).toBe(true))
    expect(fetchMock.mock.calls[0][0]).toBe('https://moabuli.com/columns/index.json')
    expect(m.columnOf(999001)).toBeTruthy()

    // 다음에 열 때 인터넷이 없어도 지난번 목록으로
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new Error('offline'))),
    )
    m = await fresh()
    m.startColumnsLive()
    expect(m.columnOf(999001)).toBeTruthy()
    await vi.waitFor(() => expect(m.useColumnsLive.getState().ready).toBe(true))
  })

  it('웹과 안드로이드 앱(moabuli.com에서 화면을 불러옴)은 받지 않는다', async () => {
    bundled.on = false
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const m = await fresh()
    m.startColumnsLive()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(m.useColumnsLive.getState().ready).toBe(true)
  })
})
