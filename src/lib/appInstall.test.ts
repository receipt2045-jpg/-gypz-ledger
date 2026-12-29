import { afterEach, describe, expect, it, vi } from 'vitest'
import { hideInstallStrip, installHidden, installKind, installStripHidden, PLAY_URL } from './appInstall'

const h = vi.hoisted(() => ({ native: false }))
vi.mock('./native', () => ({ isNative: () => h.native }))

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1'
const ANDROID =
  'Mozilla/5.0 (Linux; Android 16; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Mobile Safari/537.36'
const MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15'

afterEach(() => {
  h.native = false
  localStorage.clear()
  vi.unstubAllGlobals()
})

describe('앱 받기 — 어떤 기기인지 (2026-12-30)', () => {
  it('아이폰·안드로이드·PC를 가른다', () => {
    expect(installKind(IPHONE, 5)).toBe('ios')
    expect(installKind(ANDROID, 5)).toBe('android')
    expect(installKind(MAC, 0)).toBe('pc')
  })

  it('아이패드는 맥이라고 알려 오지만 손가락으로 누를 수 있어 아이폰과 같게 본다', () => {
    expect(installKind(MAC, 5)).toBe('ios')
  })

  it('플레이 스토어 주소의 앱 ID가 안드로이드 앱과 같다', async () => {
    const { readFileSync } = await import('node:fs')
    const id = /applicationId "([^"]+)"/.exec(readFileSync('android/app/build.gradle', 'utf8'))?.[1]
    expect(id).toBeTruthy()
    expect(new URL(PLAY_URL).searchParams.get('id')).toBe(id)
  })
})

describe('앱 받기 — 이미 앱으로 쓰면 숨긴다', () => {
  it('웹에서는 보인다', () => {
    expect(installHidden()).toBe(false)
  })

  it('앱 안에서는 숨긴다 (아이폰 앱에 플레이 스토어 버튼이 있으면 심사에서 걸린다)', () => {
    h.native = true
    expect(installHidden()).toBe(true)
  })

  it('홈 화면에 추가한 아이콘으로 열면 숨긴다', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(display-mode: standalone)' }))
    expect(installHidden()).toBe(true)
  })
})

describe('앱 받기 — 홈 한 줄 닫기', () => {
  it('닫으면 다음에도 안 뜬다', () => {
    expect(installStripHidden()).toBe(false)
    hideInstallStrip()
    expect(installStripHidden()).toBe(true)
  })
})
