import { useEffect, useRef } from 'react'
import { useLedgerStore } from './store'
import { confessionWindowStart } from './db'
import { periodDays } from './format'
import type { MonthlyLedger } from '../types'

export type LoadState = 'ready' | 'loading' | 'error'

/**
 * start부터의 소비 기록이 앱에 다 있게 하고, 다 있는지 알려 준다 (2027-01-02).
 * 앱을 열 때는 최근 62일만 읽어서, 그보다 앞선 기록까지 더하는 화면은 모자란 숫자를 보여 줬다.
 * 다 읽기 전에는 숫자 대신 '불러오는 중'을, 못 읽었으면 다시 시도를 보여 준다. start가 null이면 읽을 게 없다.
 */
export function useConfessionsSince(start: Date | null): { state: LoadState; retry: () => void } {
  const householdId = useLedgerStore((s) => s.householdId)
  const from = useLedgerStore((s) => s.confessionsFrom)
  const loading = useLedgerStore((s) => s.olderLoading > 0)
  const failed = useLedgerStore((s) => s.olderFailed)
  const load = useLedgerStore((s) => s.loadOlderConfessions)
  const startIso = start && householdId ? start.toISOString() : null
  const has = startIso === null || (from !== null && from <= startIso)

  // 실패하면 저절로 되풀이하지 않는다 — 화면을 새로 열거나 '다시 시도'를 누를 때만
  const tried = useRef<string | null>(null)
  useEffect(() => {
    if (startIso === null || from === null || has) return
    if (failed && tried.current === startIso) return
    tried.current = startIso
    void load(new Date(startIso))
  }, [startIso, from, has, failed, load])

  const state: LoadState =
    startIso === null || (has && !loading) ? 'ready' : failed && !loading ? 'error' : 'loading'
  return { state, retry: () => startIso && void load(new Date(startIso)) }
}

const monthStart = (ym: string) => new Date(`${periodDays(ym)[0]}T00:00:00`)

/** 앱을 열 때 읽는 최근 기록만으로는 모자란 달인가 */
export const isOldMonth = (ym: string) => monthStart(ym) < confessionWindowStart()

/** 정산 전이라 소비 기록으로 채우는 달 중 가장 앞 달의 첫날. 최근 기록만으로 되면 null */
export function unsettledStart(ledgers: (MonthlyLedger | undefined)[]): Date | null {
  const first = ledgers
    .filter((l) => l && !l.closed)
    .map((l) => l!.ym)
    .sort()[0]
  if (!first) return null
  return isOldMonth(first) ? monthStart(first) : null
}
