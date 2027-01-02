import { afterEach, describe, expect, it, vi } from 'vitest'
const native = vi.hoisted(() => ({ on: false }))
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => native.on } }))
import { appRouteOf, bundledApp, publicOrigin, siteFile } from './site'

afterEach(() => {
  native.on = false
})

describe('bundledApp — 화면을 앱에 담은 앱인가 (2026-12-18)', () => {
  it('웹은 어디서 열어도 아니다', () => {
    expect(bundledApp('https://moabuli.com')).toBe(false)
    expect(bundledApp('capacitor://localhost')).toBe(false)
  })
  it('앱: moabuli.com을 불러오면 아니고(지금 안드로이드), localhost면 맞다(아이폰)', () => {
    native.on = true
    expect(bundledApp('https://moabuli.com')).toBe(false)
    expect(bundledApp('https://www.moabuli.com')).toBe(false)
    expect(bundledApp('capacitor://localhost')).toBe(true)
    expect(bundledApp('https://localhost')).toBe(true)
  })
})

describe('웹(테스트 주소 localhost)에선 예전 그대로', () => {
  it('파일 주소·공유 주소를 바꾸지 않는다', () => {
    expect(siteFile('/columns/1.json')).toBe('/columns/1.json')
    expect(publicOrigin()).toBe(window.location.origin)
  })
  it('앱에 담긴 화면이면 moabuli.com을 붙인다', () => {
    native.on = true // 테스트 화면 주소는 localhost라 '앱에 담긴 화면'과 같다
    expect(siteFile('/columns/1.json')).toBe('https://moabuli.com/columns/1.json')
    expect(siteFile('https://cafeptthumb-phinf.pstatic.net/a.jpg')).toBe('https://cafeptthumb-phinf.pstatic.net/a.jpg')
    expect(publicOrigin()).toBe('https://moabuli.com')
  })
})

describe('appRouteOf — moabuli.com 링크를 앱 안 화면 경로로', () => {
  it.each([
    ['https://moabuli.com/#/column/100016', '/column/100016'],
    ['https://moabuli.com/column/100016', '/column/100016'],
    ['https://moabuli.com/column/100016/?s=1', '/column/100016/?s=1'],
    ['https://www.moabuli.com/auth/confirm?token_hash=x&type=signup', '/auth/confirm?token_hash=x&type=signup'],
    ['https://moabuli.com/', '/'],
    ['https://moabuli.com/gift-guide#/', '/gift-guide'],
    ['https://moabuli.com/leave#/leave?s=abc', '/leave?s=abc'],
    ['https://moabuli.com/#/', '/'],
    ['https://moabuli.com/%23/leave?s=abc', '/leave?s=abc'],
  ])('%s → %s', (href, route) => {
    expect(appRouteOf(href)).toBe(route)
  })
  it.each([
    'https://moabuli.com/oneteam/',
    'https://moabuli.com/book',
    'https://moabuli.com/calendar/',
    'https://moabuli.com/privacy.html',
    'https://moabuli.com/og/column/1.png',
    'https://evil.com/column/1',
    'https://moabuli.com.evil.com/',
    'mailto:x@y.z',
    '#/settings',
  ])('%s → null (앱 화면이 아님)', (href) => {
    expect(appRouteOf(href)).toBeNull()
  })
})

describe('아이폰 유니버설 링크 파일 (2026-12-21)', () => {
  it('앱 ID가 Xcode 프로젝트의 팀·번들 ID와 같고, 따로 만든 페이지는 앱으로 열지 않는다', async () => {
    const { readFileSync } = await import('node:fs')
    const aasa = JSON.parse(readFileSync('public/.well-known/apple-app-site-association', 'utf8'))
    const project = readFileSync('ios/App/App.xcodeproj/project.pbxproj', 'utf8')
    const team = /DEVELOPMENT_TEAM = (\w+);/.exec(project)?.[1]
    const bundle = /PRODUCT_BUNDLE_IDENTIFIER = ([\w.]+);/.exec(project)?.[1]
    const detail = aasa.applinks.details[0]
    expect(detail.appIDs).toEqual([`${team}.${bundle}`])
    const excluded = detail.components.filter((c: { exclude?: boolean }) => c.exclude).map((c: { '/': string }) => c['/'])
    expect(excluded).toEqual(expect.arrayContaining(['/oneteam*', '/book*', '/calendar*', '/guide*', '*.*']))
    // 마지막 규칙이 나머지 전부 — 앞의 제외 규칙이 먼저 걸려야 한다
    expect(detail.components.at(-1)['/']).toBe('*')
    expect(readFileSync('public/_headers', 'utf8').replace(/\r\n/g, '\n')).toContain('/.well-known/apple-app-site-association\n  Content-Type: application/json')
  })
})
