// 처음 보는 가게 이름을 AI로 분류 (2026-12-24) — supabase/functions/merchant-classify
// 가게 이름과 분류 목록만 보낸다. 금액·날짜·카드번호는 보내지 않는다.
import { supabase } from './supabase'
import type { Categories } from '../types'
import type { SpendCat } from './yearGoal'

export const MAX_ASK = 300

export async function askShops(
  names: string[],
  categories: Categories,
): Promise<Record<string, SpendCat>> {
  const sent = names.slice(0, MAX_ASK)
  const { data, error } = await supabase.functions.invoke('merchant-classify', {
    body: { names: sent, categories: { variable: categories.variable, fixed: categories.fixed } },
  })
  if (error) throw error
  const out: Record<string, SpendCat> = {}
  for (const it of (data?.items ?? []) as { i: number; kind: string; category: string }[]) {
    if ((it.kind === 'variable' || it.kind === 'fixed') && sent[it.i] && categories[it.kind].includes(it.category))
      out[sent[it.i]] = { kind: it.kind, category: it.category }
  }
  return out
}
