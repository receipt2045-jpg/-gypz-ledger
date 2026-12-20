import { describe, expect, it } from 'vitest'
import { appReturnUrl, codeFromAppUrl, showAppReturn } from './appReturn'

describe('앱에서 시작한 로그인을 앱으로 넘기기 (2026-12-21)', () => {
  it('첫 화면에 ?code= 로 돌아왔을 때만 앱 주소를 만든다', () => {
    expect(appReturnUrl({ pathname: '/', search: '?code=abc-123' })).toBe('moabuli://auth?code=abc-123')
    expect(appReturnUrl({ pathname: '/', search: '' })).toBeNull()
    expect(appReturnUrl({ pathname: '/', search: '?s=1' })).toBeNull()
    // 다른 화면의 ?code= 는 건드리지 않는다
    expect(appReturnUrl({ pathname: '/leave', search: '?code=abc' })).toBeNull()
  })

  it('앱이 받은 주소에서 code를 꺼내고, 다른 주소는 무시한다', () => {
    expect(codeFromAppUrl('moabuli://auth?code=abc-123')).toBe('abc-123')
    expect(codeFromAppUrl(appReturnUrl({ pathname: '/', search: '?code=a%2Bb/c' })!)).toBe('a+b/c')
    expect(codeFromAppUrl('moabuli://auth')).toBeNull()
    expect(codeFromAppUrl('https://moabuli.com/?code=abc')).toBeNull()
    expect(codeFromAppUrl('other://auth?code=abc')).toBeNull()
  })

  it('넘기는 화면에는 직접 누를 버튼이 있고, 주소에서 code를 지운다', () => {
    const root = document.createElement('div')
    window.history.replaceState(null, '', '/?code=abc')
    showAppReturn('moabuli://auth?code=abc', root)
    expect(root.querySelector('a')?.getAttribute('href')).toBe('moabuli://auth?code=abc')
    expect(root.textContent).toContain('앱으로 돌아가기')
    expect(window.location.search).toBe('')
  })
})
