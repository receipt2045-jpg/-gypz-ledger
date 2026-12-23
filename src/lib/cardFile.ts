// ── 카드사 이용내역 파일 읽기 (2026-12-24, 새해 목표) ──
// 파일은 이 기기 안에서만 읽는다. 서버로 보내거나 저장하지 않는다.
import { excelDate, readCsv, readXlsx } from './xlsx'

export interface CardTx {
  date: string // 'YYYY-MM-DD'
  time: string // 없으면 ''
  merchant: string
  /** 원. 환불은 음수 — 더하면 저절로 빠진다 */
  amount: number
  approval: string // 승인번호, 없으면 ''
  member: 1 | 2 | 'j'
}

export interface CardColumns {
  header: number // 머리줄 번호 (없으면 -1)
  date: number
  merchant: number
  amount: number
  time: number
  status: number
  approval: number
  cancelAmount: number
}

/** 옛날 .xls이거나 비밀번호가 걸린 파일 */
export class LockedFileError extends Error {}

const decode = (data: Uint8Array) => {
  const text = new TextDecoder('utf-8').decode(data)
  return text.includes('�') ? new TextDecoder('euc-kr').decode(data) : text
}

/** 확장자가 아니라 내용으로 가른다 — 카드사 .xls는 속이 HTML 표인 경우가 많다 */
export function readCardTable(data: Uint8Array): string[][] {
  if (data[0] === 0x50 && data[1] === 0x4b) return readXlsx(data)
  if (data[0] === 0xd0 && data[1] === 0xcf && data[2] === 0x11 && data[3] === 0xe0)
    throw new LockedFileError()
  const head = decode(data.slice(0, 2000)).toLowerCase()
  if (/<(html|table|!doctype|meta)/.test(head)) {
    const doc = new DOMParser().parseFromString(decode(data), 'text/html')
    return [...doc.querySelectorAll('tr')].map((tr) =>
      [...tr.children].flatMap((td) => [
        (td.textContent ?? '').replace(/\s+/g, ' ').trim(),
        // 합친 칸이 있으면 뒤 칸이 밀리지 않게
        ...Array<string>(Math.min(50, Math.max(0, Number(td.getAttribute('colspan') ?? 1) - 1))).fill(''),
      ]),
    )
  }
  return readCsv(data)
}

// 앞에 있는 것일수록 먼저 고른다
const DATE = [/^(이용|거래|승인|사용|매출)(일자|일시|날짜|일)/, /^(날짜|일자|일시)$/]
const MERCHANT = [/^(이용)?가맹점(명|이름)?$/, /^(이용|사용)(하신)?(처|곳|가맹점)(명)?$/, /^(상호|거래처)(명)?$/, /^(이용|거래|사용)?내용$|^내역$|^적요$/]
const AMOUNT = [/^(국내)?(이용|승인|거래|사용|매출)금액(원|krw)?$/, /^(국내|원화)(이용|승인|사용)?금액(원)?$/, /^금액(원)?$/, /^(이용|승인|결제)(총)?(금)?액/]
const TIME = [/^(이용|거래|승인|사용)?(시간|시각)$/]
const STATUS = [/^(취소|승인|매출|거래|이용|처리)?(상태|여부|구분)$/, /^(승인취소|취소)(여부|구분)?$/]
const APPROVAL = [/^승인번호$/]
const CANCEL = [/^취소금액(원)?$/]

const clean = (s: string | undefined) => (s ?? '').replace(/[\s()[\]_/·]/g, '').toLowerCase()

function pick(row: string[], patterns: RegExp[]): number {
  const cells = row.map(clean)
  for (const re of patterns) {
    const at = cells.findIndex((c) => re.test(c))
    if (at >= 0) return at
  }
  return -1
}

/** 날짜·가게·금액 칸 이름이 함께 있는 첫 줄. 못 찾으면 null — 화면에서 직접 고르게 한다 */
export function findColumns(rows: string[][]): CardColumns | null {
  for (let i = 0; i < Math.min(rows.length, 40); i++) {
    const row = rows[i]
    const date = pick(row, DATE)
    const merchant = pick(row, MERCHANT)
    const amount = pick(row, AMOUNT)
    if (date < 0 || merchant < 0 || amount < 0) continue
    return {
      header: i,
      date,
      merchant,
      amount,
      time: pick(row, TIME),
      status: pick(row, STATUS),
      approval: pick(row, APPROVAL),
      cancelAmount: pick(row, CANCEL),
    }
  }
  return null
}

export function parseCardDate(raw: string): string | null {
  const s = raw.trim()
  if (/^\d{5}(\.\d+)?$/.test(s)) return excelDate(Math.floor(Number(s)))
  const m =
    /^(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})/.exec(s) ??
    /^(\d{4})(\d{2})(\d{2})(?!\d{3})/.exec(s) ??
    /^(\d{2})[-./](\d{1,2})[-./](\d{1,2})/.exec(s)
  if (!m) return null
  const y = m[1].length === 2 ? `20${m[1]}` : m[1]
  const out = `${y}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
  const d = new Date(`${out}T12:00:00`)
  // 2월 31일 같은 없는 날짜는 거른다
  return !Number.isNaN(d.getTime()) && d.getDate() === Number(m[3]) ? out : null
}

export function parseCardAmount(raw: string | undefined): number | null {
  const s = (raw ?? '').replace(/[\s,₩원]/g, '')
  const m = /^(\()?([-−])?(\d+(?:\.\d+)?)\)?$/.exec(s)
  if (!m) return null
  const n = Math.round(Number(m[3]))
  return m[1] || m[2] ? -n : n
}

export interface CardRead {
  txs: CardTx[]
  cancelled: number
  /** 날짜는 있는데 가게나 원화 금액을 못 읽어 뺀 줄 */
  unread: number
}

const TOTAL = /^(합계|소계|총계|총합계)|카드대금|결제대금|선결제/
const CANCELLED = /취소|거절|환불|반품/

export function rowsToTxs(rows: string[][], c: CardColumns, member: CardTx['member']): CardRead {
  const kept: CardTx[] = []
  const voids: CardTx[] = []
  let cancelled = 0
  let unread = 0
  const statusName = c.header >= 0 && c.status >= 0 ? clean(rows[c.header][c.status]) : ''
  for (const row of rows.slice(c.header + 1)) {
    const rawDate = row[c.date] ?? ''
    const date = parseCardDate(rawDate)
    if (!date) continue // 머리줄·합계 줄·빈 줄
    const merchant = (row[c.merchant] ?? '').trim()
    if (TOTAL.test(merchant.replace(/\s/g, ''))) continue
    const amount = parseCardAmount(row[c.amount])
    if (!merchant || amount === null) {
      unread++
      continue
    }
    const tx: CardTx = {
      date,
      time: (c.time >= 0 ? row[c.time] : /\d{1,2}:\d{2}(:\d{2})?/.exec(rawDate)?.[0])?.trim() ?? '',
      merchant,
      amount: amount - Math.abs((c.cancelAmount >= 0 && parseCardAmount(row[c.cancelAmount])) || 0),
      approval: c.approval >= 0 ? (row[c.approval] ?? '').trim() : '',
      member,
    }
    const st = c.status >= 0 ? (row[c.status] ?? '').trim() : ''
    const isVoid = CANCELLED.test(st) || (/취소/.test(statusName) && /^(y|o|예)$/i.test(st))
    if (isVoid) {
      cancelled++
      voids.push(tx)
    } else if (tx.amount !== 0) kept.push(tx)
    else if (amount !== 0) cancelled++
  }
  // 취소가 따로 한 줄로 적힌 카드사 — 원래 결제도 한 건만 뺀다.
  // 승인번호가 같거나, 취소 줄이 음수일 때만. 아니면 원래 줄에 '취소'가 적힌 것이라 다른 결제를 건드리지 않는다.
  for (const v of voids) {
    const at = kept.findIndex(
      (t) =>
        t.amount === Math.abs(v.amount) &&
        (v.approval && t.approval
          ? t.approval === v.approval
          : v.amount < 0 && t.merchant === v.merchant && t.date <= v.date),
    )
    if (at >= 0) kept.splice(at, 1)
  }
  return { txs: kept, cancelled, unread }
}

/**
 * 파일끼리 겹친 결제 빼기. 같은 파일 안은 건드리지 않는다(같은 날 커피 두 잔).
 * 승인번호나 시각까지 같으면 빼고, 그걸 모르면 unsure로 세어 사용자에게 묻는다.
 */
export function mergeFiles(files: CardTx[][], dropUnsure: boolean) {
  const out: CardTx[] = []
  let dup = 0
  let unsure = 0
  for (const file of files) {
    const before = [...out]
    for (const t of file) {
      let sure = false
      const at = before.findIndex((o) => {
        if (o.date !== t.date || o.amount !== t.amount) return false
        if (o.approval && t.approval) return (sure = o.approval === t.approval)
        if (o.member !== t.member || o.merchant !== t.merchant) return false
        if (o.time && t.time) return (sure = o.time === t.time)
        sure = false
        return true
      })
      if (at < 0) {
        out.push(t)
        continue
      }
      before.splice(at, 1) // 한 건은 한 번만 짝짓는다
      if (sure) dup++
      else {
        unsure++
        if (!dropUnsure) out.push(t)
      }
    }
  }
  return { txs: out, dup, unsure }
}
