import PcColumns from '../components/PcColumns'
import { AutoLogNotice } from '../components/AutoLogRunner'
import HomeColumnPicks from '../components/HomeColumnPicks'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  BarChart3,
  Check,
  ChefHat,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Settings,
  TrendingUp,
} from 'lucide-react'
import Card from '../components/Card'
import InfoTip from '../components/InfoTip'
import InviteBanner from '../components/InviteBanner'
import { AssetTrend, type EditTarget } from '../components/AssetGlance'
import { assetTrend } from '../lib/assetTrend'
import { useFxRates } from '../lib/fx'
import { type MonthPoint } from '../components/MonthlyCombo'
import { LazyMonthlyCombo } from '../components/LazyCharts'
import { FlowCards, NetWorthCard, VariableGaugeCard } from '../components/HomeDashboard'
import TodayCard from '../components/TodayCard'
import YearGoalCard from '../components/YearGoalCard'
import YearReviewCard from '../components/YearReviewCard'
import StartGuide from '../components/StartGuide'
import { isStartGuideHidden } from '../lib/startGuide'
import { useLedgerStore } from '../lib/store'
import {
  activeYm,
  netWorthOf,
  netWorthSeries,
  resolveLedger,
  resolveSnapshot,
  currentAssets,
  summarize,
} from '../lib/carryover'
import {
  abbreviateKRW,
  currentYm,
  daysLeftInYm,
  formatMonthKorean,
  formatWon,
  formatYmKorean,
  periodDays,
  periodLabel,
  shiftYm,
} from '../lib/format'
import { TERM_TIP } from '../lib/constants'
import { NO_CONTRIBUTIONS, totalLeft } from '../lib/budgetPlan'
import PushAskSheet from '../components/PushAskSheet'
import { AppInstallStrip } from '../components/AppInstall'
import OlderRecordsNotice from '../components/OlderRecordsNotice'
import { unsettledStart, useConfessionsSince } from '../lib/useConfessionsSince'
import {
  homeCatRows,
  periodNumbers,
  periodYms,
  pickHomeCats,
  type HomePeriod,
} from '../lib/homeDashboard'

/**
 * 홈 = 자산·소비 대시보드 (2026-12-21 2안). 기록·예산·정산은 가계부 탭에서.
 * 위에서부터: 기간 고르기 → 한 달 순서 → ① 순자산 → ② 수입·지출·저축·투자 → ③ 이번 달 변동지출.
 * 자산 탭은 아래 메뉴에서 내렸다 — ① 카드를 누르면 우리집 자산으로 간다.
 */
export default function Home() {
  const navigate = useNavigate()
  const { ledgers, snapshots, profile, confessions, categories, sample } = useLedgerStore()
  // 처음 쓰는 집 — 아직 비어 있는 카드·연말회고·칼럼은 접어 두고 할 일부터 (2027-01-01 초보자 검수: "화면이 너무 많아요").
  // 자산을 넣었거나, 지난달부터 가계부를 쓴 집이거나, 시작 가이드를 닫은 집은 예전 그대로 다 보인다.
  const [showAll, setShowAll] = useState(false)
  const starter =
    !showAll &&
    !sample &&
    !isStartGuideHidden() &&
    !snapshots.some((x) => x.items.length > 0) &&
    !ledgers.some((l) => l.ym < currentYm() && l.items.length > 0)
  // 기간 — 한 달(한 달 시작일 기준) / 그해 1월부터(연간 리포트)
  const [period, setPeriod] = useState<HomePeriod>('month')
  const [periodMenu, setPeriodMenu] = useState(false)

  // 보고 있는 달 — 정산해도 자동으로 넘어가지 않고, ◀▶로 직접 선택
  const latestLedgerYm = ledgers.length ? ledgers[ledgers.length - 1].ym : activeYm(ledgers)
  // 처음엔 늘 이번 달 (2026-12-29 결영: "왜 첫화면이 8월로 뜨지?" — 마지막으로 예산·정산을 저장한 달로 열렸다)
  const [ym, setYm] = useState(currentYm)
  // 다음 달까지(예산 미리보기) — 저장이 몇 달 끊겼어도 이번 달까지는 ▶로 올 수 있게
  const maxYm = shiftYm(latestLedgerYm > currentYm() ? latestLedgerYm : currentYm(), 1)

  const ledger = resolveLedger(ledgers, ym)
  const s = summarize(ledger)

  const snapshot = ym === currentYm() ? currentAssets(snapshots) : resolveSnapshot(snapshots, ym)
  const netWorth = netWorthOf(snapshot)
  const series = netWorthSeries(snapshots, ym, 6)
  // 전체 자산 흐름 — 자산 탭과 같은 그래프. 점을 누르면 지난달과 견준 표 (2026-11-17 의견)
  const rates = useFxRates()
  const trend = useMemo(() => assetTrend(snapshots, profile, rates), [snapshots, profile, rates])
  const editAsset = (to: EditTarget) => navigate('/asset-setup', { state: to })
  const prev = series.length >= 2 ? series[series.length - 2].value : netWorth
  // 연간 리포트에선 '지난달보다' 대신 연초와 견준다 — 작년 12월 자산, 없으면 올해 처음 넣은 달
  const yearStartNet = useMemo(() => {
    const y = Number(ym.slice(0, 4))
    const before = snapshots.filter((x) => x.ym <= `${y - 1}-12`)
    if (before.length) return netWorthOf(resolveSnapshot(snapshots, `${y - 1}-12`))
    const first = snapshots
      .filter((x) => x.ym.startsWith(`${y}-`) && x.ym <= ym)
      .sort((a, b) => a.ym.localeCompare(b.ym))[0]
    return first ? netWorthOf(resolveSnapshot(snapshots, first.ym)) : netWorth
  }, [snapshots, ym, netWorth])

  // ②·③ 숫자 — 한 달이면 홈 링과 같은 가계부, 연간이면 그해 있는 달만 더한다(연간 리포트 기준)
  const nums = useMemo(
    () =>
      periodNumbers(
        (m) => (period === 'month' ? resolveLedger(ledgers, m) : ledgers.find((l) => l.ym === m)),
        confessions,
        periodYms(ym, period),
      ),
    [ledgers, confessions, ym, period],
  )
  // 정산 전인 옛 달은 소비 기록으로 채운다. 62일보다 앞선 기록이면 읽어 온 뒤에 보여 준다 (2027-01-02)
  const older = useConfessionsSince(
    unsettledStart(periodYms(ym, period).map((m) => ledgers.find((l) => l.ym === m))),
  )
  const homeCats = pickHomeCats(categories.variable, nums.variableCats, profile.homeCats)
  const catRows = homeCatRows(homeCats, nums.variableCats)
  const periodTitle = period === 'year' ? `${ym.slice(0, 4)}년 연간 리포트` : formatYmKorean(ym)
  const periodSub = period === 'year' ? `1월 ~ ${formatMonthKorean(ym)} 누적` : periodLabel(ym)

  // 최근 6개월 지출·순자산 콤보 데이터
  const combo: MonthPoint[] = series.map((pt) => ({
    label: formatMonthKorean(pt.ym),
    expense: summarize(resolveLedger(ledgers, pt.ym)).expense,
    netWorth: pt.value,
  }))

  const settledMembers = ledger.settledMembers ?? []
  const memberNames: [string, string] = [profile.member1Name, profile.member2Name]

  // 이번 달 할 일 — 시작하고 10일 안엔 예산, 끝나기 7일 전부터 정산.
  // 달력 날짜가 아니라 우리집 한 달로 센다 (2027-01-02: 17일에 시작하는 집은 9일째에 정산하라고 떴다)
  const thisYm = currentYm()
  const leftDays = daysLeftInYm(thisYm) // 오늘 포함
  const day = periodDays(thisYm).length - leftDays + 1
  const thisLedger = resolveLedger(ledgers, thisYm)
  const thisPlanned = thisLedger.items.some((it) => it.planned > 0)
  // 예산 표의 '아직 정하지 않은 돈' (2026-10-07) — 월초에 남아 있으면 마저 정하자고
  const unassigned = totalLeft(thisLedger.items, thisLedger.contributions ?? NO_CONTRIBUTIONS)
  const todo: { text: string; cta: string; onClick: () => void } | null =
    day <= 10 && !thisPlanned
      ? {
          text: '이번 달 예산 세울 때예요',
          cta: '예산 세우기',
          onClick: () => navigate('/budget', { state: { ym: thisYm } }),
        }
      : day <= 10 && unassigned > 0
        ? {
            text: `아직 정하지 않은 돈 ${abbreviateKRW(unassigned)}`,
            cta: '마저 정하기',
            onClick: () => navigate('/budget', { state: { ym: thisYm } }),
          }
        : leftDays <= 7 && !thisLedger.closed
          ? {
              text: '이번 달 정산할 때예요',
              cta: '정산하기',
              onClick: () => navigate('/checkup', { state: { ym: thisYm, mode: 'settle' } }),
            }
          : null

  return (
    <div className="animate-fade-up space-y-4 pb-24">
      {/* 앱 처음 알림 안내 (웹·예시에선 안 뜬다) */}
      <PushAskSheet />
      {/* 결제 알림으로 바로 적은 것 (2026-12-20) */}
      <AutoLogNotice />
      {/* 앱 받기 한 줄 (2026-12-30) — 웹에서만, ✕를 누르면 다시 안 뜬다 */}
      <AppInstallStrip />
      {/* 기간 고르기(◀ 2026년 12월 ⌄ ▶) + 연간 리포트·집밥·설정 */}
      <div className="flex items-center justify-between gap-2 pt-2">
        <div className="relative flex items-center gap-0.5">
          <button
            onClick={() => setYm(shiftYm(ym, period === 'year' ? -12 : -1))}
            className="flex h-8 w-8 items-center justify-center rounded-full text-sub active:bg-line"
            aria-label={period === 'year' ? '이전 해' : '이전 달'}
          >
            <ChevronLeft size={20} />
          </button>
          <button
            onClick={() => setPeriodMenu((v) => !v)}
            aria-haspopup="menu"
            aria-expanded={periodMenu}
            className="flex min-w-[110px] flex-col items-start px-1"
          >
            <span className="flex items-center gap-0.5 text-[16px] font-bold text-ink">
              {periodTitle}
              <ChevronDown size={16} className="text-cap" />
            </span>
            <span className="tnum text-[11.5px] font-medium text-cap">{periodSub}</span>
          </button>
          <button
            onClick={() => setYm(shiftYm(ym, period === 'year' ? 12 : 1))}
            disabled={period === 'year' ? ym.slice(0, 4) >= maxYm.slice(0, 4) : ym >= maxYm}
            className="flex h-8 w-8 items-center justify-center rounded-full text-sub active:bg-line disabled:opacity-25"
            aria-label={period === 'year' ? '다음 해' : '다음 달'}
          >
            <ChevronRight size={20} />
          </button>
          {periodMenu && (
            <div
              role="menu"
              className="absolute left-8 top-full z-20 mt-1 w-[150px] overflow-hidden rounded-card bg-card py-1 shadow-cta"
            >
              {(
                [
                  ['이번 달', () => (setPeriod('month'), setYm(currentYm()))],
                  ['월별', () => setPeriod('month')],
                  [
                    '연간 리포트',
                    () => (setPeriod('year'), ym > currentYm() && setYm(currentYm())),
                  ],
                ] as const
              ).map(([label, pick]) => {
                const on =
                  label === '연간 리포트'
                    ? period === 'year'
                    : period === 'month' && (label === '이번 달') === (ym === currentYm())
                return (
                  <button
                    key={label}
                    role="menuitem"
                    onClick={() => {
                      pick()
                      setPeriodMenu(false)
                    }}
                    className={`block w-full px-4 py-2.5 text-left text-[14px] active:bg-bg ${on ? 'font-bold text-brand' : 'font-medium text-ink'}`}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center">
          <button
            onClick={() => navigate('/yearly')}
            className="flex h-8 w-8 items-center justify-center rounded-full text-cap active:bg-line"
            aria-label="연간 리포트"
          >
            <BarChart3 size={19} />
          </button>
          <button
            onClick={() => navigate('/meals')}
            className="flex h-8 w-8 items-center justify-center rounded-full text-cap active:bg-line"
            aria-label="집밥 식단"
          >
            <ChefHat size={19} />
          </button>
          <button
            onClick={() => navigate('/settings')}
            className="flex h-8 w-8 items-center justify-center rounded-full text-cap active:bg-line"
            aria-label="설정"
          >
            <Settings size={20} />
          </button>
        </div>
      </div>

      {/* 한 달 순서 — 예산 → 정산 → 자산 (2026-12-12 결영이네: "예산·결산·자산 세우는 게 맨 위로").
          처음 온 사람이 뭘 어떤 순서로 하는지 바로 보이게 번호와 때를 붙였다 */}
      <div className="grid grid-cols-3 gap-2">
        <QuickAction
          step={1}
          when="월초"
          emoji="📝"
          label="예산 세우기"
          onClick={() => navigate('/budget', { state: { ym } })}
        />
        <QuickAction
          step={2}
          when="월말"
          emoji="✅"
          label="정산하기"
          onClick={() => navigate('/checkup', { state: { ym, mode: 'settle' } })}
        />
        <QuickAction
          step={3}
          when="정산 후"
          emoji="🏦"
          label="자산 입력"
          onClick={() => navigate('/asset-setup')}
        />
      </div>

      <p className="-mt-2 px-1 text-[12px] text-cap">
        정산은 월말에 이번 달 번 돈·쓴 돈을 맞춰 보는 일이에요
      </p>

      {/* 새해 목표 (2026-12-24) · 부부 연말회고 (2026-12-27) — 2027-01-31까지만 */}
      {!starter && <YearGoalCard />}
      {!starter && <YearReviewCard />}

      {/* 처음 쓰는 집 — 할 일 하나씩 (2026-10-23). 다 끝내거나 닫으면 사라진다 */}
      <StartGuide />

      {/* ① 순자산 — 자산 종류별 비율 + 누구 이름으로. 누르면 우리집 자산 (2026-12-21 2안) */}
      {!starter && (
        <NetWorthCard
          title={`${formatMonthKorean(ym)} 순자산`}
          netWorth={netWorth}
          prevNetWorth={period === 'year' ? yearStartNet : prev}
          first={!snapshots.some((x) => x.ym < ym && x.items.length > 0)}
          compareLabel={period === 'year' ? '연초보다' : '지난달보다'}
          items={snapshot.items}
          owners={[profile.member1Name, profile.member2Name, '공동', ...(profile.childNames ?? [])]}
          onOpen={() => navigate('/assets')}
        />
      )}

      {/* ② 수입 · 지출 · 저축·투자 — 예전 홈 링 이름 그대로 */}
      <OlderRecordsNotice state={older.state} onRetry={older.retry} />
      {older.state === 'ready' && (
        <FlowCards
          income={nums.summary.income}
          incomeByMember={nums.incomeByMember}
          memberNames={memberNames}
          expense={nums.summary.expense}
          budget={nums.budget}
          savingInvest={nums.summary.saving + nums.summary.investment}
          savingInvestRate={nums.summary.savingInvestRate}
          onOpen={() => navigate('/monthly')}
        />
      )}

      {/* ③ 이번 달 변동지출 — 설정에서 고른 종류(없으면 예산 큰 5개). 소비 기록을 저장하면 바로 다시 센다 */}
      {older.state === 'ready' && homeCats.length > 0 && (
        <VariableGaugeCard
          title={
            period === 'year'
              ? `${ym.slice(0, 4)}년 변동지출`
              : ym === currentYm()
                ? '이번 달 변동지출'
                : `${formatMonthKorean(ym)} 변동지출`
          }
          total={nums.variable}
          rows={catRows}
          future={period === 'month' && ym > currentYm()}
          onRow={() => navigate('/monthly')}
          onPick={() => navigate('/settings', { state: { focus: 'home-cats' } })}
        />
      )}

      {/* 전체 자산 흐름 — 홈에서도 바로 (2026-11-17 의견). 점을 누르면 그 달 표 */}
      {!starter && <AssetTrend series={trend.series} onEdit={editAsset} />}

      {/* 혼자 쓰는 집이면 배우자 초대 — 정산은 둘 다 해야 끝난다 */}
      <InviteBanner />

      {/* PC에서는 두 칸 — 왼쪽: 오늘 할 일, 오른쪽: 이번 달 숫자 (2026-10-06) */}
      {starter ? (
        <>
          <TodayCard ym={ym} gauge={false} />
          <button
            onClick={() => setShowAll(true)}
            className="flex w-full items-center justify-center gap-1 rounded-card bg-card px-4 py-3.5 text-[14px] font-bold text-sub shadow-card active:bg-line"
          >
            순자산·연말회고·칼럼도 보기 <ChevronDown size={16} />
          </button>
        </>
      ) : (
        <PcColumns
          left={
            <>
              {/* 오늘 카드 — 매일의 기록이 예산·연말정산으로 이어지는 허브 */}
              {/* 변동지출 게이지는 위 ③ 카드로 옮겼다 (2026-12-21) */}
              <TodayCard ym={ym} gauge={false} />

              {/* 이번 달 할 일 — 월초 예산 / 월말 정산 */}
              {todo && (
                <button
                  onClick={todo.onClick}
                  className="flex w-full items-center justify-between gap-3 rounded-card bg-brand/10 px-4 py-3 text-left active:bg-brand/15"
                >
                  <span className="text-[14px] font-bold text-ink">🔔 {todo.text}</span>
                  <span className="flex shrink-0 items-center gap-0.5 text-[13px] font-bold text-brand">
                    {todo.cta}
                    <ChevronRight size={16} />
                  </span>
                </button>
              )}

              {/* 돈 공부 칼럼 — PC에서는 왼쪽 빈 곳에 (2026-12-12) */}
              <div className="hidden lg:block">
                <HomeColumnPicks />
              </div>
            </>
          }
          right={
            <>
              {/* 잉여현금 + 정산 상태 */}
              <Card onClick={() => navigate('/monthly')}>
                {ledger.closed ? (
                  <>
                    <p className="text-[13px] font-medium text-cap">
                      {formatMonthKorean(ym)} 남는 돈
                      <InfoTip text={TERM_TIP.surplus} />
                    </p>
                    <p
                      className={`tnum mt-1 text-[24px] font-extrabold ${s.surplus < 0 ? 'text-danger' : 'text-ink'}`}
                    >
                      {formatWon(s.surplus)}
                    </p>
                    <p className="mt-1.5 text-[14px] font-medium text-sub">
                      {s.surplus === 0
                        ? '한 푼도 남김없이 계획됐어요'
                        : s.surplus > 0
                          ? `아직 ${formatWon(s.surplus)}이 계획되지 않았어요`
                          : `${formatWon(-s.surplus)}만큼 초과 지출됐어요`}
                    </p>
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between">
                      <p className="text-[15px] font-bold text-ink">
                        아직 {formatMonthKorean(ym)} 정산 전이에요
                      </p>
                      <ChevronRight size={18} className="shrink-0 text-cap" />
                    </div>
                    <p className="mt-1.5 text-[14px] font-medium text-sub">
                      가계부 탭에서 예산을 세우고 정산해요
                    </p>
                  </>
                )}
                {/* 부부 정산 상태 */}
                <div className="mt-3 flex gap-2 border-t border-line pt-3">
                  {([1, 2] as const).map((m) => {
                    const done = settledMembers.includes(m)
                    return (
                      <span
                        key={m}
                        className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-bold ${
                          done ? 'bg-brand/10 text-brand' : 'bg-bg text-cap'
                        }`}
                      >
                        {done && <Check size={12} />}
                        {memberNames[m - 1]} {done ? '완료' : '대기'}
                      </span>
                    )
                  })}
                </div>
              </Card>

              {/* 월별 지출·순자산 콤보 차트 */}
              <Card>
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-[13px] font-medium text-cap">최근 6개월 지출·순자산</p>
                  <TrendingUp size={16} className="text-brand" />
                </div>
                <LazyMonthlyCombo data={combo} />
              </Card>

              {/* 폰에서는 맨 아래에 */}
              <div className="lg:hidden">
                <HomeColumnPicks count={3} />
              </div>
            </>
          }
        />
      )}
    </div>
  )
}

/** 홈 맨 위 한 달 순서 버튼 — 번호 · 이모지 · 이름 · 할 때 */
function QuickAction({
  step,
  when,
  emoji,
  label,
  onClick,
}: {
  step: number
  when: string
  emoji: string
  label: string
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      aria-label={`${step}. ${label} (${when})`}
      className="relative flex flex-col items-center gap-1 rounded-card bg-card pb-2.5 pt-3.5 shadow-card transition-transform active:scale-95"
    >
      <span className="tnum absolute left-2.5 top-2 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-brand text-[11px] font-bold text-white">
        {step}
      </span>
      <span className="text-[20px] leading-none">{emoji}</span>
      <span className="text-[12.5px] font-bold text-ink">{label}</span>
      <span className="text-[11px] text-cap">{when}</span>
    </button>
  )
}
