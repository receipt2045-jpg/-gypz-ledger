// 카드·은행 앱 캡처로 소비 기록 적기 (2026-11-24) — supabase/functions/spend-capture
// "매일 기록 부분에 캡처본 올리면 바로 자동 저장해 주는 거 만들 수 있어?"
import { supabase } from './supabase'
import { CaptureError, shrinkImage, toBase64 } from './stockDb'
import { parseConfessionText, type ParsedEntry } from './confessParser'
import type { Categories, CategoryGroup, Confession } from '../types'

export interface SpendCaptureItem {
  date: string
  merchant: string
  amount: number
  kind: 'variable' | 'fixed' | 'income'
  category: string
  confident: boolean
}

export async function readSpendCapture(
  file: Blob,
  categories: Categories,
  today: string,
): Promise<SpendCaptureItem[]> {
  const image = await toBase64(await shrinkImage(file, 2000))
  const { data, error } = await supabase.functions.invoke('spend-capture', {
    body: {
      image,
      mediaType: 'image/jpeg',
      categories: {
        variable: categories.variable,
        fixed: categories.fixed,
        income: categories.income,
      },
      today,
    },
  })
  if (error) {
    const status = (error as { context?: { status?: number } }).context?.status
    throw new CaptureError(status === 401 ? 'login' : status === 429 ? 'limit' : 'failed')
  }
  return (data?.items ?? []) as SpendCaptureItem[]
}

export interface CaptureDraft extends ParsedEntry {
  date: string
  /** 흐리거나 잘려서 금액·날짜를 다시 봐야 하는 건 */
  unsure?: boolean
  /** 날짜를 캡처에서 그대로 못 써서 고쳐 넣은 이유 — 확인 화면에 보여 준다 */
  dateNote?: string
}

const dayOf = (iso: string) => new Date(iso).toLocaleDateString('sv-SE')
const DAY = 24 * 60 * 60 * 1000
const toMs = (day: string) => new Date(`${day}T12:00:00`).getTime()
const daysBetween = (a: string, b: string) => Math.round(Math.abs(toMs(a) - toMs(b)) / DAY)
/** 캡처 날짜로 믿는 범위 — 이보다 오래되면 연도를 잘못 읽은 걸로 본다 */
const RECENT_DAYS = 120
/** 같은 가게·같은 금액이면 날짜가 이만큼 달라도 같은 건으로 본다 (날짜를 잘못 적어 둔 기록도 잡게) */
const NEAR_DAYS = 7

/**
 * 캡처에서 읽은 날짜를 믿을 수 있게 고른다 (2026-11-30 제보: "날짜도 제대로 입력이 안 돼").
 * - 앞날이거나 120일보다 오래됐으면 연도를 잘못 읽은 것 — 같은 월·일로 올해(앞날이면 작년)를 써 본다
 * - 그래도 안 맞거나 날짜가 없으면 고른 날짜 + 확인 안내
 */
export function pickCaptureDate(
  raw: string,
  fallback: string,
  today: string,
): { date: string; note?: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || Number.isNaN(toMs(raw)))
    return { date: fallback, note: '캡처에 날짜가 안 보여서 고른 날짜로 넣었어요' }
  if (raw <= today && daysBetween(raw, today) <= RECENT_DAYS) return { date: raw }
  const year = Number(today.slice(0, 4))
  const md = raw.slice(5)
  for (const y of [year, year - 1]) {
    const d = `${y}-${md}`
    if (d <= today && !Number.isNaN(toMs(d)) && daysBetween(d, today) <= RECENT_DAYS)
      return { date: d, note: `캡처 날짜(${raw})의 연도를 ${y}년으로 고쳤어요` }
  }
  return { date: fallback, note: `캡처 날짜(${raw})가 이상해서 고른 날짜로 넣었어요` }
}

const norm = (s: string | undefined) =>
  (s ?? '').replace(/\(주\)|㈜|주식회사|\s/g, '').toLowerCase()
/** 같은 가게로 볼지 — 메모에 가게 이름이 들어 있거나 그 반대 */
const sameShop = (a: string | undefined, b: string | undefined) => {
  const x = norm(a)
  const y = norm(b)
  return x.length >= 2 && y.length >= 2 && (x.includes(y) || y.includes(x))
}
const flowOf = (kind: string) => (kind === 'income' ? 'in' : 'out')

/**
 * 읽은 결과 → 확인 화면 항목.
 * - 종류: 우리 집이 고쳐 가르친 말(별칭)이 먼저, 없으면 캡처를 읽으며 고른 것, 그것도 없으면 기타
 * - 이미 적힌 건이면 빼고 dup으로 돌려준다 (캡처를 두 번 올려도 두 번 안 적히게)
 *   · 같은 날·같은 금액·같은 방향(쓴 돈/들어온 돈) — 종류(변동·고정)를 나중에 바꿨어도 잡는다
 *   · 같은 가게·같은 금액이 7일 안에 있으면 — 날짜를 잘못 적어 둔 기록도 잡는다 (2026-11-30 제보)
 * - 날짜는 pickCaptureDate로 고른다
 */
export function captureToDrafts(
  items: SpendCaptureItem[],
  categories: Categories,
  aliases: Record<string, string>,
  existing: (Pick<Confession, 'createdAt' | 'amount' | 'kind'> & { note?: string })[],
  fallbackDate: string,
  today: string,
): { drafts: CaptureDraft[]; dup: string[] } {
  const drafts: CaptureDraft[] = []
  const dup: string[] = []
  const have = existing.map((c) => ({
    day: dayOf(c.createdAt),
    amount: c.amount,
    flow: flowOf(c.kind),
    note: c.note,
  }))
  for (const it of items) {
    const amount = Math.round(Math.abs(Number(it.amount) || 0))
    if (amount <= 0) continue
    const merchant = String(it.merchant ?? '')
      .replace(/\(주\)|㈜|주식회사/g, '')
      .trim()
    const { date, note: dateNote } = pickCaptureDate(String(it.date ?? ''), fallbackDate, today)
    const kind: CategoryGroup = it.kind === 'income' || it.kind === 'fixed' ? it.kind : 'variable'

    let category = ''
    let matched = false
    const parsed = merchant
      ? parseConfessionText(`${merchant} ${amount}원`, categories, aliases).entries[0]
      : undefined
    if (parsed?.matched && (parsed.kind === kind || kind === 'variable')) {
      category = parsed.category
      matched = true
    } else if (categories[kind].includes(it.category)) {
      category = it.category
      matched = true
    }
    // 못 찾았으면 이 집에 실제로 있는 종류로 (파서와 같은 규칙)
    let finalKind: CategoryGroup =
      parsed?.matched && category === parsed.category ? parsed.kind : kind
    if (!matched) {
      if (kind === 'income' && categories.income.length) category = categories.income[0]
      else {
        finalKind = 'variable'
        category = categories.variable.includes('기타')
          ? '기타'
          : (categories.variable[0] ?? '기타')
      }
    }

    const flow = flowOf(finalKind)
    const isDup = have.some(
      (h) =>
        h.amount === amount &&
        h.flow === flow &&
        (h.day === date || (daysBetween(h.day, date) <= NEAR_DAYS && sameShop(h.note, merchant))),
    )
    if (isDup) {
      dup.push(`${merchant || category} ${amount.toLocaleString('ko-KR')}원`)
      continue
    }
    drafts.push({
      category,
      kind: finalKind,
      amount,
      note: merchant || undefined,
      raw: merchant,
      matched,
      date,
      ...(it.confident === false ? { unsure: true } : {}),
      ...(dateNote ? { dateNote } : {}),
    })
  }
  return { drafts, dup }
}
