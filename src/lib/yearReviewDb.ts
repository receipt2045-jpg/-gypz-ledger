import { supabase } from './supabase'
import { packAnswers, REVIEW_YEAR, toAnswers, type Answers, type Room, type Shared, type Who } from './yearReview'

/** 부부 연말회고 저장 — supabase/year-review.sql 의 함수로만 읽고 쓴다 */
export interface ReviewView {
  mine: Answers
  myStep: number
  theirStep: number
  /** 둘 다 끝나야 온다 */
  theirs: Answers | null
  shared: Shared
}

function view(data: unknown): ReviewView | null {
  if (!data || typeof data !== 'object') return null
  const d = data as Record<string, unknown>
  return {
    mine: toAnswers(d.mine),
    myStep: Number(d.myStep) || 0,
    theirStep: Number(d.theirStep) || 0,
    theirs: d.theirs ? toAnswers(d.theirs) : null,
    shared: (d.shared ?? {}) as Shared,
  }
}

/** 못 읽으면 'failed', 아직 없는 회고면 null */
export async function getReview(r: Room): Promise<ReviewView | null | 'failed'> {
  const { data, error } = await supabase.rpc('year_review_get', { p_id: r.id, p_role: r.me })
  return error ? 'failed' : view(data)
}

export async function saveAnswers(r: Room, answers: Answers, step: number): Promise<ReviewView | null> {
  const { data, error } = await supabase.rpc('year_review_save', {
    p_id: r.id,
    p_year: REVIEW_YEAR,
    p_role: r.me,
    p_answers: packAnswers(answers),
    p_step: step,
  })
  return error ? null : view(data)
}

export async function saveShared(r: Room, patch: Shared): Promise<ReviewView | null> {
  const { data, error } = await supabase.rpc('year_review_share', {
    p_id: r.id,
    p_role: r.me,
    p_patch: patch,
  })
  return error ? null : view(data)
}

export async function deleteReview(id: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('year_review_delete', { p_id: id })
  return !error && data === true
}

export async function isSignedIn(): Promise<boolean> {
  const { data } = await supabase.auth.getSession()
  return !!data.session
}

export async function keepReview(r: Room): Promise<boolean> {
  const { data, error } = await supabase.rpc('year_review_keep', { p_id: r.id, p_role: r.me })
  return !error && data === true
}

export interface KeptReview extends Room {
  year: number
}
export async function keptReviews(): Promise<KeptReview[]> {
  const { data, error } = await supabase.rpc('year_review_kept')
  if (error || !Array.isArray(data)) return []
  return (data as { id: string; year: number; role: Who }[]).map((k) => ({ id: k.id, year: k.year, me: k.role }))
}
