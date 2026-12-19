import PcColumns from '../components/PcColumns'
import { AutoLogNotice } from '../components/AutoLogRunner'
import HomeColumnPicks from '../components/HomeColumnPicks'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  BarChart3,
  Check,
  ChefHat,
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
import ProgressBar from '../components/ProgressBar'
import StatGauges from '../components/StatGauges'
import TodayCard from '../components/TodayCard'
import StartGuide from '../components/StartGuide'
import { useLedgerStore } from '../lib/store'
import {
  activeYm,
  netWorthOf,
  netWorthSeries,
  resolveLedger,
  resolveSnapshot,
  summarize,
} from '../lib/carryover'
import {
  abbreviateKRW,
  currentYm,
  formatMonthKorean,
  formatPercent,
  formatWon,
  formatYmKorean,
  shiftYm,
  signedAbbrev,
} from '../lib/format'
import { TERM_TIP } from '../lib/constants'
import { NO_CONTRIBUTIONS, totalLeft } from '../lib/budgetPlan'
import { computeRoadmap, roadmapInput } from '../lib/roadmap'
import PushAskSheet from '../components/PushAskSheet'

/**
 * 홈 = 대시보드만. 기록(고백·예산·정산·자산 등록)은 각 탭에서:
 * 고백 → 하단 가운데 탭 / 예산·정산 → 가계부 탭 / 자산 등록 → 자산 탭
 */
export default function Home() {
  const navigate = useNavigate()
  const { ledgers, snapshots, profile } = useLedgerStore()

  // 보고 있는 달 — 정산해도 자동으로 넘어가지 않고, ◀▶로 직접 선택
  const latestLedgerYm = ledgers.length ? ledgers[ledgers.length - 1].ym : activeYm(ledgers)
  // 다음 달 예산을 미리 세웠어도 처음엔 이번 달 (11-01 의견: "로그인하면 12월부터 봐져요")
  const [ym, setYm] = useState(() => (latestLedgerYm > currentYm() ? currentYm() : latestLedgerYm))
  const maxYm = shiftYm(latestLedgerYm, 1) // 다음 달까지(예산 미리보기)

  const ledger = resolveLedger(ledgers, ym)
  const s = summarize(ledger)

  const snapshot = resolveSnapshot(snapshots, ym)
  const netWorth = netWorthOf(snapshot)
  const series = netWorthSeries(snapshots, ym, 6)
  // 전체 자산 흐름 — 자산 탭과 같은 그래프. 점을 누르면 지난달과 견준 표 (2026-11-17 의견)
  const rates = useFxRates()
  const trend = useMemo(() => assetTrend(snapshots, profile, rates), [snapshots, profile, rates])
  const editAsset = (to: EditTarget) => navigate('/asset-setup', { state: to })
  const prev = series.length >= 2 ? series[series.length - 2].value : netWorth
  const delta = signedAbbrev(netWorth - prev)

  // 최근 6개월 지출·순자산 콤보 데이터
  const combo: MonthPoint[] = series.map((pt) => ({
    label: formatMonthKorean(pt.ym),
    expense: summarize(resolveLedger(ledgers, pt.ym)).expense,
    netWorth: pt.value,
  }))

  const targetRatio = profile.targetNetWorth > 0 ? netWorth / profile.targetNetWorth : 0
  // 목표 카드 한 줄 — 로드맵 페이지와 같은 계산 (지금 달 기준)
  const reachYm = useMemo(() => {
    const now = currentYm()
    const input = roadmapInput(profile, netWorthOf(resolveSnapshot(snapshots, now)), now)
    return input.target > 0 && input.monthlySaving > 0 ? computeRoadmap(input).reachYm : null
  }, [profile, snapshots])
  const settledMembers = ledger.settledMembers ?? []
  const memberNames: [string, string] = [profile.member1Name, profile.member2Name]

  // 이번 달 할 일 — 월초엔 예산, 월말엔 정산 (이번 달 기준)
  const today = new Date()
  const day = today.getDate()
  const thisYm = currentYm()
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
        : day >= 25 && !thisLedger.closed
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
      {/* 달 선택 + 설정 */}
      <div className="relative flex items-center justify-center gap-3 pt-2">
        <button
          onClick={() => setYm(shiftYm(ym, -1))}
          className="flex h-8 w-8 items-center justify-center rounded-full text-sub active:bg-line"
          aria-label="이전 달"
        >
          <ChevronLeft size={20} />
        </button>
        <span className="min-w-[110px] text-center text-[16px] font-bold text-ink">
          {formatYmKorean(ym)}
        </span>
        <button
          onClick={() => setYm(shiftYm(ym, 1))}
          disabled={ym >= maxYm}
          className="flex h-8 w-8 items-center justify-center rounded-full text-sub active:bg-line disabled:opacity-25"
          aria-label="다음 달"
        >
          <ChevronRight size={20} />
        </button>
        <div className="absolute right-0 flex items-center">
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

      {/* 처음 쓰는 집 — 할 일 하나씩 (2026-10-23). 다 끝내거나 닫으면 사라진다 */}
      <StartGuide />

      {/* 순자산 헤더 */}
      <header className="px-1">
        <p className="text-[13px] text-cap">
          {formatMonthKorean(ym)} 순자산
          <InfoTip text={TERM_TIP.netWorth} />
        </p>
        <h1 className="tnum mt-1 text-[34px] font-extrabold leading-tight tracking-tight text-ink">
          {abbreviateKRW(netWorth)}
        </h1>
        <p
          className={`mt-1 text-[14px] font-semibold ${delta.zero ? 'text-cap' : delta.positive ? 'text-brand' : 'text-danger'}`}
        >
          지난달보다 {delta.zero ? '변동 없음' : delta.text}
        </p>
      </header>

      {/* 세워 둔 목표 한 줄(🎯)은 뺐다 (2026-12-12) — 목표 세우기 화면을 9/30에 빼서 고치거나 지울 곳이 없었고,
          세운 때 자산이 비어 있으면 0%에서 안 움직였다. "첫 화면에 이건 뭐야?" */}

      {/* 전체 자산 흐름 — 홈에서도 바로 (2026-11-17 의견). 점을 누르면 그 달 표 */}
      <AssetTrend series={trend.series} onEdit={editAsset} />

      {/* 혼자 쓰는 집이면 배우자 초대 — 정산은 둘 다 해야 끝난다 */}
      <InviteBanner />

      {/* PC에서는 두 칸 — 왼쪽: 오늘 할 일, 오른쪽: 이번 달 숫자 (2026-10-06) */}
      <PcColumns
        left={
          <>
            {/* 오늘 카드 — 매일의 기록이 예산·연말정산으로 이어지는 허브 */}
            <TodayCard ym={ym} />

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
            {/* 미니 게이지 4종 (수입·지출·저축률·순자산) */}
            <StatGauges
              income={s.income}
              expense={s.expense}
              savingInvestRate={s.savingInvestRate}
              netWorth={netWorth}
              targetNetWorth={profile.targetNetWorth}
            />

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

            {/* 10년 목표 진행바 */}
            <Card onClick={() => navigate('/roadmap')}>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[15px] font-bold text-ink">10년 목표 순자산</p>
                <ChevronRight size={18} className="text-cap" />
              </div>
              <div className="mb-2 flex items-end justify-between">
                <span className="tnum text-[20px] font-extrabold text-brand">
                  {formatPercent(targetRatio)}
                </span>
                <span className="tnum text-[13px] font-medium text-sub">
                  목표 {abbreviateKRW(profile.targetNetWorth)}
                </span>
              </div>
              <ProgressBar ratio={targetRatio} />
              {profile.targetNetWorth > netWorth && (
                <p className="mt-2 text-[13px] font-medium text-sub">
                  목표까지{' '}
                  <b className="tnum text-brand">
                    {abbreviateKRW(profile.targetNetWorth - netWorth)}
                  </b>{' '}
                  남았어요.{' '}
                  {reachYm
                    ? `지금 속도면 ${formatYmKorean(reachYm)}이에요`
                    : '로드맵에서 목표를 정해 보세요'}
                </p>
              )}
              {profile.targetNetWorth > 0 && netWorth >= profile.targetNetWorth && (
                <p className="mt-2 text-[13px] font-bold text-brand">10년 목표에 닿았어요</p>
              )}
            </Card>

            {/* 폰에서는 맨 아래에 */}
            <div className="lg:hidden">
              <HomeColumnPicks count={3} />
            </div>
          </>
        }
      />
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
