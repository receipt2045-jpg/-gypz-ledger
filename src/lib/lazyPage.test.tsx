import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { lazyPage } from './lazyPage'
import { dropBadFiles, onPreloadError } from './chunkReload'

describe('화면 나눠 받기', () => {
  it('받는 동안 기다리는 표시, 받으면 화면, 다시 열면 바로', async () => {
    const load = vi.fn(async () => ({ default: ({ n }: { n: number }) => <p>화면 {n}</p> }))
    const Page = lazyPage(load)
    const first = render(<Page n={1} />)
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(await screen.findByText('화면 1')).toBeInTheDocument()
    first.unmount()
    render(<Page n={2} />)
    expect(screen.getByText('화면 2')).toBeInTheDocument()
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('못 받으면 그 자리에서 안내한다', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const Page = lazyPage(() => Promise.reject<{ default: () => null }>(new Error('offline')))
    render(<Page />)
    expect(await screen.findByText('화면을 못 불러왔어요')).toBeInTheDocument()
  })

  it('새 파일로 다시 여는 중(빈 값)이면 오류로 보지 않는다', async () => {
    const Page = lazyPage(() => Promise.resolve(undefined as unknown as { default: () => null }))
    render(<Page />)
    await act(async () => undefined)
    expect(screen.getByRole('status')).toBeInTheDocument()
  })
})

describe('지워진 옛 파일', () => {
  const reload = vi.fn()
  beforeEach(() => {
    sessionStorage.clear()
    vi.stubGlobal('location', { ...window.location, reload })
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    reload.mockClear()
  })
  const event = () => new Event('vite:preloadError', { cancelable: true })

  it('한 번 다시 열고, 1분 안에 또 나면 멈춘다', async () => {
    const e = event()
    expect(onPreloadError(e, 1_000_000)).toBe(true)
    expect(e.defaultPrevented).toBe(true)
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1))
    expect(onPreloadError(event(), 1_030_000)).toBe(false)
    expect(onPreloadError(event(), 1_061_000)).toBe(true)
  })

  it('인터넷이 끊겼으면 새로고침하지 않는다', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    expect(onPreloadError(event())).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })

  it('앱 파일 자리에 저장된 HTML만 새로 받는다', async () => {
    const bad = 'https://moabuli.com/assets/Confess-abc.js'
    const fetchMock = vi.fn(
      async (_u: string, _o?: RequestInit) =>
        new Response('<html>', { headers: { 'content-type': 'text/html' } }),
    )
    vi.stubGlobal('fetch', fetchMock)
    await dropBadFiles(`Failed to fetch dynamically imported module: ${bad}`)
    expect(fetchMock).toHaveBeenCalledWith(bad, { cache: 'reload' })
  })
})
