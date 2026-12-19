// 결제 알림 자동 기록 (2026-12-19) — 결영 설계안 「모아불리 결제 알림 자동 기록 연동」
// 단축어가 보낸 결제 알림은 Edge Function auto-log가 읽어 auto_log_inbox에 쌓는다(supabase/auto-log.sql).
// 앱은 여기서 내 전용 키를 만들고, 확인함을 읽어 기록 화면 확인 단계로 넘긴 뒤 상태를 바꾼다.
import { supabase } from './supabase'
import type { SpendCaptureItem } from './spendCapture'

/** 단축어가 보내는 주소 */
export const AUTO_LOG_URL = 'https://moabuli.com/api/auto-log'

/**
 * 미리 만들어 둔 아이폰 단축어 공유 링크(iCloud) — 받으면서 내 주소만 붙여 넣게 (2026-12-20)
 * 결영이 '가져오기 질문'을 넣은 단축어를 공유하면 여기에 넣는다. 비어 있으면 직접 만드는 안내만 보인다
 */
export const AUTO_LOG_SHORTCUT_URL = ''

export interface AutoLogPending {
  id: string
  memberNo: 1 | 2
  amount: number
  merchant: string
  hint: string
  pay: string
  paidAt: string
}

export interface AutoLogKeyState {
  /** 키를 만든 적이 있는지 */
  has: boolean
  createdAt?: string
  /** 마지막으로 알림이 들어온 때 */
  lastUsedAt?: string
}

export async function fetchAutoLogKey(): Promise<AutoLogKeyState> {
  const { data, error } = await supabase
    .from('auto_log_tokens')
    .select('created_at, last_used_at')
    .maybeSingle()
  if (error) throw error
  if (!data) return { has: false }
  return { has: true, createdAt: data.created_at, lastUsedAt: data.last_used_at ?? undefined }
}

/** 새 키 — 예전 키는 바로 못 쓰게 된다. 돌려받은 키는 다시 볼 수 없다 */
export async function issueAutoLogKey(householdId: string): Promise<string> {
  const { data, error } = await supabase.rpc('issue_auto_log_token', { hid: householdId })
  if (error) throw error
  return String(data)
}

export async function revokeAutoLogKey(): Promise<void> {
  const { error } = await supabase.rpc('revoke_auto_log_token')
  if (error) throw error
}

export async function fetchAutoLogPending(householdId: string): Promise<AutoLogPending[]> {
  const { data, error } = await supabase
    .from('auto_log_inbox')
    .select('id, member_no, amount, merchant, hint, pay, paid_at')
    .eq('household_id', householdId)
    .eq('status', 'pending')
    .order('paid_at', { ascending: true })
    .limit(50)
  if (error) throw error
  return (data ?? []).map((r) => ({
    id: r.id,
    memberNo: r.member_no === 2 ? 2 : 1,
    amount: Number(r.amount),
    merchant: r.merchant ?? '',
    hint: r.hint ?? '',
    pay: r.pay ?? '',
    paidAt: r.paid_at,
  }))
}

/** 기록했으면 done, 안 적기로 했으면 dismissed */
export async function settleAutoLog(ids: string[], status: 'done' | 'dismissed'): Promise<void> {
  if (!ids.length) return
  const { error } = await supabase.from('auto_log_inbox').update({ status }).in('id', ids)
  if (error) throw error
}

/** 확인함 건 → 캡처 읽기와 같은 모양(captureToDrafts가 그 집 카테고리·별칭으로 다시 맞춘다) */
export function pendingToCaptureItems(rows: AutoLogPending[]): SpendCaptureItem[] {
  return rows.map((r) => ({
    date: new Date(r.paidAt).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }),
    merchant: r.merchant,
    amount: r.amount,
    kind: 'variable',
    category: r.hint,
    confident: true,
  }))
}
