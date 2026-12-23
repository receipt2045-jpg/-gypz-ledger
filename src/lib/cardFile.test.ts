import { describe, expect, it } from 'vitest'
import {
  findColumns, LockedFileError, mergeFiles, parseCardAmount, parseCardDate, readCardTable, rowsToTxs,
  type CardTx,
} from './cardFile'
import { writeXlsx } from './xlsx'

const read = (rows: string[][]) => rowsToTxs(rows, findColumns(rows)!, 1)
const enc = (s: string) => new TextEncoder().encode(s)

describe('카드 파일 읽기', () => {
  it('엑셀 — 머리줄 위에 안내 줄이 있어도 찾는다', () => {
    const rows = readCardTable(
      writeXlsx([
        ['카드 이용내역'],
        ['이용일자', '이용시간', '가맹점명', '이용금액', '승인번호'],
        ['2026.03.02', '12:10', '가게A', '12,000', '111'],
        ['합계', '', '', '12,000', ''],
      ]),
    )
    expect(read(rows).txs).toEqual([
      { date: '2026-03-02', time: '12:10', merchant: '가게A', amount: 12000, approval: '111', member: 1 },
    ])
  })
  it('속이 HTML 표인 .xls', () => {
    const rows = readCardTable(
      enc('<html><table><tr><th>거래일시</th><th>이용하신 곳</th><th>승인금액(원)</th></tr><tr><td>2026-01-05 09:30</td><td>가게B</td><td>3,000원</td></tr></table></html>'),
    )
    expect(read(rows).txs[0]).toMatchObject({ date: '2026-01-05', time: '09:30', amount: 3000 })
  })
  it('비밀번호·옛날 엑셀은 따로 알린다', () => {
    expect(() => readCardTable(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]))).toThrow(LockedFileError)
  })
  it('결제일·취소일자·가맹점번호·해외금액을 잘못 고르지 않는다', () => {
    const c = findColumns([['결제일', '취소일자', '가맹점번호', '이용일', '가맹점명', '해외이용금액', '이용금액']])
    expect(c).toMatchObject({ date: 3, merchant: 4, amount: 6 })
  })
  it('칸을 못 찾으면 null', () => expect(findColumns([['a', 'b']])).toBeNull())
  it('날짜와 금액', () => {
    expect(parseCardDate('20260302')).toBe('2026-03-02')
    expect(parseCardDate('26.3.2')).toBe('2026-03-02')
    expect(parseCardDate('2026년 3월 2일')).toBe('2026-03-02')
    expect(parseCardDate('2026-02-31')).toBeNull()
    expect(parseCardDate('합계')).toBeNull()
    expect(parseCardAmount('-1,500원')).toBe(-1500)
    expect(parseCardAmount('USD 12')).toBeNull()
  })
})

describe('취소', () => {
  const head = ['이용일', '가맹점명', '이용금액', '상태', '승인번호']
  it('원래 줄에 취소가 적힌 곳 — 똑같은 다른 결제는 남긴다', () => {
    const r = read([head, ['2026-01-01', '카페', '5000', '취소', '1'], ['2026-01-01', '카페', '5000', '정상', '2']])
    expect(r.txs.map((t) => t.approval)).toEqual(['2'])
    expect(r.cancelled).toBe(1)
  })
  it('취소가 음수로 따로 적힌 곳 — 원래 결제도 뺀다', () => {
    const r = read([head, ['2026-01-01', '옷', '50000', '승인', ''], ['2026-01-03', '옷', '-50000', '취소', '']])
    expect(r.txs).toEqual([])
  })
  it('취소금액 칸이 있으면 뺀 만큼만 남는다', () => {
    const r = read([['이용일', '가맹점명', '이용금액', '취소금액'], ['2026-01-01', '옷', '50000', '20000']])
    expect(r.txs[0].amount).toBe(30000)
  })
})

describe('파일끼리 겹침', () => {
  const t = (o: Partial<CardTx>): CardTx => ({ date: '2026-01-01', time: '', merchant: '카페', amount: 5000, approval: '', member: 1, ...o })
  it('승인번호가 같으면 한 번만', () => {
    expect(mergeFiles([[t({ approval: '1' })], [t({ approval: '1' })]], false)).toMatchObject({ dup: 1, unsure: 0 })
  })
  it('같은 파일의 커피 두 잔은 둘 다 남긴다', () => {
    expect(mergeFiles([[t({}), t({})]], true).txs).toHaveLength(2)
  })
  it('시각을 모르면 고른 대로', () => {
    expect(mergeFiles([[t({})], [t({})]], false)).toMatchObject({ unsure: 1, txs: [t({}), t({})] })
    expect(mergeFiles([[t({})], [t({})]], true).txs).toHaveLength(1)
  })
})
