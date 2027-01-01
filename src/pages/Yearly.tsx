import PcColumns from '../components/PcColumns'
import { useCallback, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import Card from '../components/Card'
import { LazySavingRateBars } from '../components/LazyCharts'
import OccasionSection from '../components/OccasionSection'
import OlderRecordsNotice from '../components/OlderRecordsNotice'
import { useLedgerStore } from '../lib/store'
import { isOldMonth, unsettledStart, useConfessionsSince } from '../lib/useConfessionsSince'
import { summarize } from '../lib/carryover'
import { confessSums } from '../lib/confessLedger'
import { currentYm, formatComma, ymOfDay } from '../lib/format'
import { GROUP_LABEL, GROUP_ORDER } from '../lib/constants'
import type { CategoryGroup } from '../types'

export default function Yearly() {
  const navigate = useNavigate()
  const { ledgers, occasions, removeOccasion, updateOccasion, confessions } = useLedgerStore()
  const [year, setYear] = useState(() => Number(currentYm().slice(0, 4)))

  const yms = useMemo(
    () => Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`),
    [year],
  )

  const ledgerByYm = useMemo(() => {
    const m = new Map<string, (typeof ledgers)[number]>()
    ledgers.filter((l) => l.ym.startsWith(String(year))).forEach((l) => m.set(l.ym, l))
    return m
  }, [ledgers, year])

  // 정산 전인 옛 달이 있으면 그 달 기록까지 읽어 온다 (2027-01-02: 62일 지난 달의 변동지출이 비었다)
  const older = useConfessionsSince(unsettledStart([...ledgerByYm.values()]))

  // 정산 전인 달의 변동지출은 아직 실제값이 없어 빈칸이었다 — 가계부 탭처럼 소비 기록 합계로 채운다 (2026-11-19 점검)
  const logOf = (ym: string, category: string, member: 1 | 2) => {
    let sum = 0
    for (const [key, v] of confessSums(confessions, ym)) {
      const [m, g, ...rest] = key.split(':')
      if (m === String(member) && g === 'variable' && rest.join(':') === category) sum += v
    }
    return sum
  }
  const fromLog = (ym: string, group: CategoryGroup) =>
    group === 'variable' && !ledgerByYm.get(ym)?.closed

  const actualOf = (ym: string, group: CategoryGroup, category: string) => {
    const l = ledgerByYm.get(ym)
    if (!l) return 0
    const rows = l.items.filter((it) => it.group === group && it.category === category)
    if (!fromLog(ym, group)) return rows.reduce((a, it) => a + it.actual, 0)
    // 사람마다 따로 — 한 사람만 실제값을 넣었을 때 배우자 소비 기록이 통째로 빠졌다 (2026-12-03 정산 점검)
    return ([1, 2] as const).reduce((sum, m) => {
      const actual = rows.filter((it) => it.member === m).reduce((a, it) => a + it.actual, 0)
      const settled = l.settledMembers?.includes(m)
      return sum + (settled || actual ? actual : logOf(ym, category, m))
    }, 0)
  }

  const groupTotalOf = (ym: string, group: CategoryGroup) => {
    const l = ledgerByYm.get(ym)
    if (!l) return 0
    // 표에 줄이 없는 분류(카페·배달 등)로 적은 기록까지 합계엔 넣는다
    if (fromLog(ym, group)) {
      const inTable = catByGroup[group].reduce((a, c) => a + actualOf(ym, group, c), 0)
      let others = 0
      for (const [key, v] of confessSums(confessions, ym)) {
        const [, g, ...rest] = key.split(':')
        if (g === 'variable' && !catByGroup[group].includes(rest.join(':'))) others += v
      }
      return inTable + others
    }
    return l.items.filter((it) => it.group === group).reduce((a, it) => a + it.actual, 0)
  }

  const catByGroup = useMemo(() => {
    const map = {} as Record<CategoryGroup, string[]>
    GROUP_ORDER.forEach((g) => {
      const set = new Set<string>()
      ledgerByYm.forEach((l) =>
        l.items.filter((it) => it.group === g).forEach((it) => set.add(it.category)),
      )
      map[g] = [...set]
    })
    return map
  }, [ledgerByYm])

  const rateData = yms.map((ym) => {
    const l = ledgerByYm.get(ym)
    const rate = l ? Math.round(summarize(l).savingInvestRate * 100) : 0
    return { label: `${Number(ym.split('-')[1])}월`, rate, has: !!l }
  })

  const yearOccasions = occasions.filter((o) => ymOfDay(o.date).startsWith(String(year)))
  const occasionTotal = yearOccasions.reduce((a, o) => a + o.amount, 0)
  const hasData = ledgerByYm.size > 0

  // 폰에선 1~6월만 보여 여름에 시작한 집은 빈 표 같았다 — 이번 달(지난해는 12월)이 보이게 민다 (2026-12-22)
  const scrollToNow = useCallback(
    (el: HTMLDivElement | null) => {
      if (!el) return
      const now = currentYm()
      const target = yms.includes(now) ? now : yms.at(-1)!
      const th = el.querySelector<HTMLElement>(`[data-ym="${target}"]`)
      if (th) el.scrollLeft = th.offsetLeft + th.offsetWidth - el.clientWidth
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 해가 바뀔 때만 다시 민다
    [year],
  )

  // 4,000원처럼 만원 밑으로 반올림돼 0이 되는 값은 '0'이 아니라 빈칸으로 (0처럼 보이면 오해한다)
  const toMan = (v: number) => {
    const man = Math.round(v / 10000)
    return man === 0 ? '' : formatComma(man)
  }

  return (
    <div className="animate-fade-up space-y-4">
      {/* 연도 선택 */}
      <div className="flex items-center justify-center gap-4 pt-2">
        <button
          onClick={() => setYear((y) => y - 1)}
          className="flex h-9 w-9 items-center justify-center rounded-full text-sub active:bg-line"
          aria-label="이전 해"
        >
          <ChevronLeft size={22} />
        </button>
        <h1 className="min-w-[96px] text-center text-[18px] font-bold text-ink">{year}년</h1>
        <button
          onClick={() => setYear((y) => y + 1)}
          className="flex h-9 w-9 items-center justify-center rounded-full text-sub active:bg-line"
          aria-label="다음 해"
        >
          <ChevronRight size={22} />
        </button>
      </div>

      {/* PC에서는 두 칸 (2026-10-06) */}
      <PcColumns
        left={
          <>
            {/* 연말정산 미리보기 — '올해의 돈' 화면이라 여기가 입구 (홈 오늘 카드에서도 진입) */}
            <button
              onClick={() => navigate('/year-end-tax')}
              className="w-full rounded-card bg-card px-5 py-4 text-left shadow-card active:bg-line"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[15px] font-bold text-ink">
                    연말정산 미리보기 — 누구 카드로 쓸까
                  </p>
                  <p className="mt-1 text-[13.5px] leading-relaxed text-sub">
                    부부 카드값은 합쳐지지 않아요. 연봉만 넣으면 지금 누구 카드가 유리한지 보여
                    줘요.
                  </p>
                </div>
                <ChevronRight size={20} className="shrink-0 text-cap" />
              </div>
            </button>

            {/* 결산 매트릭스 */}
            <Card className="!px-3 !py-4">
              <div className="mb-2 flex items-center justify-between px-2">
                <h2 className="text-[15px] font-bold text-ink">연간 결산</h2>
                <span className="text-[12px] text-cap">단위: 만원</span>
              </div>
              <OlderRecordsNotice state={older.state} onRetry={older.retry} />
              {hasData ? (
                <div ref={scrollToNow} className="thin-scroll overflow-x-auto">
                  <table className="tnum w-full border-collapse text-right text-[12px]">
                    <thead>
                      <tr className="text-cap">
                        <th className="sticky left-0 z-10 min-w-[72px] whitespace-nowrap bg-card px-2 py-1.5 text-left font-semibold">
                          항목
                        </th>
                        {yms.map((ym) => (
                          <th
                            key={ym}
                            data-ym={ym}
                            className="min-w-[42px] px-1.5 py-1.5 font-semibold"
                          >
                            {Number(ym.split('-')[1])}월
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {GROUP_ORDER.map((g) => (
                        <FragmentGroup
                          key={g}
                          group={g}
                          categories={catByGroup[g]}
                          yms={yms}
                          actualOf={actualOf}
                          groupTotalOf={groupTotalOf}
                          toMan={toMan}
                          hasMonth={(ym) => ledgerByYm.has(ym)}
                          waiting={(ym) =>
                            older.state !== 'ready' && fromLog(ym, g) && isOldMonth(ym)
                          }
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="px-2 py-6 text-center text-[13px] text-cap">
                  {year}년 결산 데이터가 없어요
                </p>
              )}
            </Card>
          </>
        }
        right={
          <>
            {/* 월별 저축·투자율 */}
            <Card>
              <h2 className="mb-3 text-[15px] font-bold text-ink">월별 저축·투자율</h2>
              <div className="h-40 w-full">
                <LazySavingRateBars data={rateData} />
              </div>
            </Card>

            {/* 비정기 지출 — 연간 조회 전용 (기록·추가는 가계부 탭) */}
            <OccasionSection
              items={yearOccasions}
              yearTotal={occasionTotal}
              onRemove={removeOccasion}
              onUpdate={updateOccasion}
              emptyText={`${year}년 기록이 없어요 · 가계부 탭에서 적을 수 있어요`}
            />
          </>
        }
      />
    </div>
  )
}

function FragmentGroup({
  group,
  categories,
  yms,
  actualOf,
  groupTotalOf,
  toMan,
  hasMonth,
  waiting,
}: {
  /** 아직 다 못 읽은 기록으로 채우는 칸인가 — 모자란 숫자 대신 '…' */
  waiting: (ym: string) => boolean
  /** 그 달 가계부가 있나 — 없으면 0이 아니라 '–' (2026-11-19 점검) */
  hasMonth: (ym: string) => boolean
  group: CategoryGroup
  categories: string[]
  yms: string[]
  actualOf: (ym: string, g: CategoryGroup, c: string) => number
  groupTotalOf: (ym: string, g: CategoryGroup) => number
  toMan: (v: number) => string
}) {
  if (categories.length === 0) return null
  return (
    <>
      <tr className="bg-brand/5 font-bold text-ink">
        <td className="sticky left-0 z-10 min-w-[72px] whitespace-nowrap bg-bg px-2 py-1.5 text-left">
          {GROUP_LABEL[group]}
        </td>
        {yms.map((ym) => (
          <td key={ym} className="px-1.5 py-1.5">
            {!hasMonth(ym) ? '–' : waiting(ym) ? '…' : toMan(groupTotalOf(ym, group))}
          </td>
        ))}
      </tr>
      {categories.map((cat) => (
        <tr key={cat} className="text-sub">
          <td className="sticky left-0 z-10 min-w-[72px] whitespace-nowrap bg-card px-2 py-1.5 pl-4 text-left">
            {cat}
          </td>
          {yms.map((ym) => (
            <td key={ym} className="px-1.5 py-1.5">
              {!hasMonth(ym) ? '–' : waiting(ym) ? '…' : toMan(actualOf(ym, group, cat))}
            </td>
          ))}
        </tr>
      ))}
    </>
  )
}
