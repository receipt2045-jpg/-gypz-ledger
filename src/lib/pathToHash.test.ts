import { describe, expect, it } from 'vitest'
import { hashFromPath } from './pathToHash'

describe('해시 없이 들어온 주소 — 링크 서비스가 #을 떼거나 바꿔도 계산기가 뜬다', () => {
  it('/leave → /#/leave', () => {
    expect(hashFromPath('/leave', '', '')).toBe('/#/leave')
  })

  it('#이 %23으로 바뀐 주소', () => {
    expect(hashFromPath('/%23/leave', '', '')).toBe('/#/leave')
  })

  it('공유 숫자(?s=)도 그대로 따라간다', () => {
    expect(hashFromPath('/%23/leave', '?s=abc', '')).toBe('/#/leave?s=abc')
    expect(hashFromPath('/%23/leave%3Fs%3Dabc', '', '')).toBe('/#/leave?s=abc')
    expect(hashFromPath('/leave', '?s=abc', '')).toBe('/#/leave?s=abc')
  })

  it('메일 링크 /auth/confirm 쿼리를 해시로 옮긴다', () => {
    expect(hashFromPath('/auth/confirm', '?token_hash=a&type=signup', '')).toBe('/#/auth/confirm?token_hash=a&type=signup')
  })

  it('주소 뒤에 빈 #/ 가 붙어도 첫 화면이 아니라 그 글로 간다 (2027-01-02 결영 제보)', () => {
    expect(hashFromPath('/gift-guide', '', '#/')).toBe('/#/gift-guide')
    expect(hashFromPath('/column/100023/', '', '#/')).toBe('/#/column/100023/')
    expect(hashFromPath('/leave', '?s=abc', '#/')).toBe('/#/leave?s=abc')
  })

  it('글 안 자리(#share-sec-4)가 붙어도 그 글로 간다', () => {
    expect(hashFromPath('/gift-guide', '', '#share-sec-4')).toBe('/#/gift-guide')
  })

  it('진짜 주소 + # 화면이 둘 다 있으면 # 화면을 열고, 앞 주소는 비운다', () => {
    expect(hashFromPath('/leave/', '', '#/leave?s=abc')).toBe('/#/leave?s=abc')
    expect(hashFromPath('/share', '?src=ig', '#/gold')).toBe('/?src=ig#/gold')
  })

  it('로그인 값이 든 #은 건드리지 않는다', () => {
    expect(hashFromPath('/', '', '#access_token=a&type=signup')).toBeNull()
    expect(hashFromPath('/auth/confirm', '', '#access_token=a&type=signup')).toBeNull()
  })

  it('이미 해시가 있거나 첫 화면이면 건드리지 않는다', () => {
    expect(hashFromPath('/', '', '#/leave')).toBeNull()
    expect(hashFromPath('/', '', '')).toBeNull()
    expect(hashFromPath('/index.html', '', '')).toBeNull()
    expect(hashFromPath('/', '?code=x', '')).toBeNull() // 로그인 돌아오는 주소
  })
})
