import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** 배포가 퍼지는 사이 잘못 저장된 앱 파일을 스스로 다시 받아 여는지 (public/boot-check.js, 2026-12-30) */
const CODE = readFileSync('public/boot-check.js', 'utf8')
const MAIN = `${window.location.origin}/assets/index-new.js`

const res = (type: string) => ({ ok: true, headers: { get: () => type } })
const HTML = res('text/html; charset=utf-8')
const JS = res('application/javascript')
const reload = vi.fn()
const fetchMock = vi.fn()

function boot() {
  // location.reload는 jsdom에서 바꿀 수 없어 가짜 location을 넣어 돌린다
  new Function('location', 'fetch', CODE)({ href: 'https://moabuli.com/', reload }, fetchMock)
}
const failMain = () =>
  document.querySelector('script[src*="/assets/"]')!.dispatchEvent(new Event('error'))

// 테스트마다 새로 돌리므로 앞 테스트가 걸어 둔 감시를 떼어 낸다
const added: Parameters<typeof window.removeEventListener>[] = []
const add = window.addEventListener.bind(window)

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(window, 'addEventListener').mockImplementation(
    (...a: Parameters<typeof window.addEventListener>) => {
      added.push(a as Parameters<typeof window.removeEventListener>)
      add(...a)
    },
  )
  vi.stubGlobal('fetch', fetchMock)
  sessionStorage.clear()
  reload.mockReset()
  fetchMock.mockReset()
  document.body.innerHTML = '<div id="root"></div>'
  const s = document.createElement('script')
  s.type = 'text/plain' // jsdom이 진짜로 받지 않게
  s.src = MAIN
  document.body.appendChild(s)
})
afterEach(() => {
  added.splice(0).forEach((a) => window.removeEventListener(...a))
  vi.restoreAllMocks()
  vi.clearAllTimers()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('앱 파일이 잘못 저장됐을 때', () => {
  it('저장된 걸 버리고 새로 받은 뒤 한 번 다시 연다', async () => {
    fetchMock.mockImplementation(async (_u, o) => (o.cache === 'reload' ? JS : HTML))
    boot()
    failMain()
    await vi.advanceTimersByTimeAsync(100)
    expect(fetchMock).toHaveBeenLastCalledWith(MAIN, { cache: 'reload' })
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('아직 퍼지는 중이면 받을 수 있을 때까지 기다렸다가 연다', async () => {
    let ready = false
    fetchMock.mockImplementation(async () => (ready ? JS : HTML))
    boot()
    failMain()
    await vi.advanceTimersByTimeAsync(12_000)
    expect(reload).not.toHaveBeenCalled()
    ready = true
    await vi.advanceTimersByTimeAsync(5_000)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('파일이 멀쩡하면(오래된 웹뷰 등) 다시 열지 않는다', async () => {
    fetchMock.mockResolvedValue(JS)
    boot()
    await vi.advanceTimersByTimeAsync(20_000)
    expect(reload).not.toHaveBeenCalled()
  })

  it('다시 열었는데 또 막히면 끝없이 새로고침하지 않는다', async () => {
    fetchMock.mockImplementation(async (_u, o) => (o.cache === 'reload' ? JS : HTML))
    sessionStorage.setItem('moabuli.healed', String(Date.now()))
    boot()
    failMain()
    await vi.advanceTimersByTimeAsync(20_000)
    expect(reload).not.toHaveBeenCalled()
  })
})
