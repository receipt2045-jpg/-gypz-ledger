import { describe, expect, it } from 'vitest'
import { DEFAULT_HAPPY, computeHappy, type HappyInput } from './happyHouse'
import { DEFAULT_BAG, computeBag, dutyOf, type BagInput } from './japanBag'

const happy = (p: Partial<HappyInput>) => computeHappy({ ...DEFAULT_HAPPY, ...p })

describe('행복주택 소득 기준', () => {
  it('툰 숫자와 같다 — 청년 1인 457만 6,036원, 부부 645만·맞벌이 762만', () => {
    expect(happy({}).limit).toBe(4_576_036)
    expect(happy({ who: 'newly' }).limit).toBe(6_452_897)
    expect(happy({ who: 'newly', dual: true }).limit).toBe(7_626_151)
    expect(happy({ who: 'newly', people: 3 }).limit).toBe(8_168_429)
    expect(happy({ who: 'newly', people: 3, dual: true }).limit).toBe(9_802_115)
  })
  it('딱 기준이면 되고 1원이라도 넘으면 안 된다', () => {
    expect(happy({ income: 4_576_036 }).ok).toBe(true)
    expect(happy({ income: 4_576_037 })).toMatchObject({ ok: false, left: -1 })
  })
  it('자녀·맞벌이 가산을 더하고, 표에 없는 칸은 있는 줄까지만', () => {
    expect(happy({ who: 'newly', people: 4, dual: true, babies: '2' }).limit).toBe(12_323_083)
    expect(happy({ who: 'newly', people: 2, dual: true, babies: '1' })).toMatchObject({ limit: 7_626_151, plus: 20 })
    expect(happy({ who: 'newly', people: 3, babies: '1' })).toMatchObject({ limit: 8_985_272, asset: 379_000_000, car: 49_960_000 })
  })
  it('6인부터는 한 명에 57만 9,278원씩 더한다', () => {
    expect(happy({ who: 'senior', people: 6 }).limit).toBe(9_326_985 + 579_278)
  })
  it('혼자 사는 청년은 자녀·가구원 칸에 남은 값이 있어도 1인 기준', () => {
    expect(happy({ people: 4, babies: '0' }).people).toBe(1)
  })
  it('대학생은 자동차가 없어야 한다', () => {
    expect(happy({ who: 'student', alone: false, people: 3 })).toMatchObject({ car: 0, asset: 108_000_000 })
  })
})

const RATE = { JPY: 8.3, USD: 1_375 }
const bag = (p: Partial<BagInput> = {}) => computeBag({ ...DEFAULT_BAG, ...p }, RATE)

describe('일본 쇼핑 실구매가', () => {
  it('툰 숫자와 같다 — 80만원에 세금 12만원, 자진신고 8만 4천원, 아끼는 돈 약 50만원', () => {
    const r = computeBag({ ...DEFAULT_BAG, yen: 209_000 }, { JPY: 10, USD: 1_375 })
    expect(r.price).toBeCloseTo(1_900_000)
    expect(r.taxable).toBeCloseTo(800_000)
    expect(r.duty).toBe(120_000)
    expect(r.cut).toBeCloseTo(36_000)
    expect(r.saving).toBeCloseTo(516_000)
    expect(r.luxury).toBe(false)
  })
  it('옷은 18%, 고급 가방은 192만 3천원 넘는 금액에 45%', () => {
    expect(dutyOf(1_000_000, 'wear')).toBe(180_000)
    expect(dutyOf(1_923_000, 'bag')).toBe(288_450)
    expect(dutyOf(2_923_000, 'bag')).toBe(738_450)
    expect(dutyOf(2_923_000, 'etc')).toBe(438_450)
  })
  it('자진신고 감면은 20만원까지', () => {
    expect(bag({ yen: 800_000 }).cut).toBe(200_000)
  })
  it('면세 한도 안이면 세금이 없다', () => {
    expect(bag({ yen: 100_000 })).toMatchObject({ duty: 0, cut: 0, penalty: 0 })
  })
  it('세금 빼고 5,000엔이 안 되면 환급이 없고, 안 받으면 물건값이 그대로', () => {
    expect(bag({ yen: 5_000 }).back).toBe(0)
    expect(bag({ yen: 5_500 }).back).toBeGreaterThan(0)
    const r = bag({ refund: false })
    expect(r.price).toBe(r.shop)
  })
  it('200만원 넘는 가방은 알려 준다', () => {
    expect(bag({ yen: 300_000 }).luxury).toBe(true)
    expect(bag({ yen: 300_000, kind: 'wear' }).luxury).toBe(false)
  })
})
