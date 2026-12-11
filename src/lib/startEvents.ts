// 로그인 전 단계 세기 (2026-12-12) — supabase/start-funnel.sql
// 예시 보기·로그인 없이 쓰기 시작·첫 기록·로그인 누름을 기기마다 단계별로 한 번만 보낸다.
// 누가 했는지는 보내지 않는다(단계 이름과 시각뿐). 실패해도 화면엔 아무 일 없다.
import { supabase } from './supabase'

export type StartStep = 'preview' | 'guest_start' | 'guest_first_record' | 'guest_login_click'

const SENT_KEY = 'moabuli.startSent'

function sentSteps(): StartStep[] {
  try {
    const v = JSON.parse(localStorage.getItem(SENT_KEY) ?? '[]')
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

export function logStartStep(step: StartStep) {
  // 개발 서버·테스트에서 눌러 본 건 세지 않는다
  if (import.meta.env.DEV) return
  const sent = sentSteps()
  if (sent.includes(step)) return
  try {
    localStorage.setItem(SENT_KEY, JSON.stringify([...sent, step]))
  } catch {
    return // 기억을 못 하면 매번 보내게 되니 아예 안 보낸다
  }
  void supabase
    .from('start_events')
    .insert({ step })
    .then(({ error }) => {
      if (error) console.warn('[start] 단계 기록 실패:', error.message)
    })
}

export interface FunnelWeek {
  week: string
  previews: number
  guest_starts: number
  guest_records: number
  guest_login_clicks: number
  signed_up: number
  made_household: number
  first_record: number
  first_budget: number
  first_asset: number
  back_after_week: number
}

/** 운영자 전용 — 주별 단계 수 (서버가 staff인지 확인한다) */
export async function fetchStartFunnel(weeks = 8): Promise<FunnelWeek[]> {
  const { data, error } = await supabase.rpc('admin_start_funnel', { weeks })
  if (error) throw new Error(error.message)
  return (data ?? []) as FunnelWeek[]
}
