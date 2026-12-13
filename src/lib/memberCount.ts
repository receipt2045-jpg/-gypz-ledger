import { useEffect, useState } from 'react'
import { supabase } from './supabase'

/**
 * 가입한 사람 수 — '지금 N명이 함께 쓰고 있어요' (로그인 화면과 같은 숫자).
 * 못 받아 오거나 너무 적으면 null — 그때는 줄 자체를 숨긴다.
 */
export function useMemberCount(): number | null {
  const [n, setN] = useState<number | null>(null)
  useEffect(() => {
    let alive = true
    supabase.rpc('public_member_count').then(({ data, error }) => {
      if (alive && !error && typeof data === 'number' && data >= 10) setN(data)
    })
    return () => {
      alive = false
    }
  }, [])
  return n
}
