import { useNavigate } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { useLedgerStore } from '../lib/store'
import { resolveLedger } from '../lib/carryover'
import { monthConfessions } from '../lib/confessLedger'
import { streakOf } from '../lib/reactions'
import {
  cardSpentFromConfessions,
  cardSpentTotal,
  readYearEndInput,
  recommendCard,
} from '../lib/yearEndTax'
import { useConfessionsSince } from '../lib/useConfessionsSince'
import { currentYm, formatYmKorean, wonOrShort as won } from '../lib/format'

const dayKey = (d: Date) => d.toLocaleDateString('sv-SE')

/**
 * 오늘 카드 — 매일의 행동(고백)이 큰 그림(예산·연말정산)에 어떻게 닿는지
 * 한 카드에서 보여준다. 홈이 대시보드(숲)라면 이 카드는 오늘 할 일(나무).
 *
 * 세 줄: ① 고백 스트릭 ② 변동지출 게이지(고백 누적 ÷ 예산) ③ 오늘 쓸 카드
 */
export default function TodayCard({
  ym,
  gauge = true,
}: {
  ym?: string
  /** 변동지출 게이지 줄 — 홈은 '이번 달 변동지출' 카드가 따로 있어 끈다 (2026-12-21) */
  gauge?: boolean
} = {}) {
  const navigate = useNavigate()
  const { confessions, confessionsFrom, memberNo, ledgers, profile } = useLedgerStore()

  const me = memberNo ?? 1
  // 홈에서 다른 달을 고르면 그 달 변동지출로 (2026-11-19 점검: 어느 달을 봐도 이번 달 숫자였다)
  const nowYm = currentYm()
  const thisYm = ym ?? nowYm
  const isNow = thisYm === nowYm
  const today = dayKey(new Date())

  // ① 고백 줄
  const streak = streakOf(confessions, me)
  // 최근 62일만 읽어 두므로, 끊긴 날이 읽은 범위 밖이면 더 길 수도 있다 — 틀린 숫자 대신 '60일 넘게' (2027-01-02)
  const brokeAt = new Date()
  brokeAt.setHours(0, 0, 0, 0)
  brokeAt.setDate(brokeAt.getDate() - streak)
  const streakText =
    streak >= 60 && confessionsFrom && brokeAt < new Date(confessionsFrom)
      ? `${Math.floor(streak / 10) * 10}일 넘게 연속`
      : `${streak}일 연속`
  const confessedToday = confessions.some(
    (c) => c.memberNo === me && dayKey(new Date(c.createdAt)) === today,
  )

  // ② 게이지 줄 — 부부가 이번 달 고백한 변동지출 합 ÷ 변동지출 예산 합
  const monthLedger = resolveLedger(ledgers, thisYm)
  const budget = monthLedger.items
    .filter((it) => it.group === 'variable')
    .reduce((sum, it) => sum + it.planned, 0)
  // 정산을 끝낸 지난달은 정산한 실제 금액으로 — 기록이 없으면 '0원'으로 보였다
  const settledPast = !isNow && monthLedger.closed
  const confessed = settledPast
    ? monthLedger.items
        .filter((it) => it.group === 'variable')
        .reduce((sum, it) => sum + it.actual, 0)
    : monthConfessions(confessions, thisYm)
        .filter((c) => c.kind === 'variable')
        .reduce((sum, c) => sum + c.amount, 0)
  const ratio = budget > 0 ? confessed / budget : 0
  const over = budget > 0 && confessed > budget

  // ③ 카드 줄 — 연말정산 입력이 있으면 오늘 유리한 카드
  // 오늘 긁는 돈은 올해 것이라, 1·2월에도 올해 쓴 돈으로 고른다 (연말정산 화면만 지난해)
  const thisYear = new Date().getFullYear()
  const yearEnd = readYearEndInput(String(thisYear))
  // 직접 넣은 사용액이 없으면 고백에 카드 주인을 남긴 만큼으로 본다
  const cardFromApp = cardSpentFromConfessions(confessions, String(thisYear))
  const hasSalary = yearEnd.gross1 > 0 && yearEnd.gross2 > 0
  // 기록으로 채울 칸이 있으면 올해 1월 1일 것부터 다 있어야 한다 (2027-01-02: 3월부터 1월 카드값이 빠졌다)
  const cardLog = useConfessionsSince(
    hasSalary && !(yearEnd.spent1 > 0 && yearEnd.spent2 > 0) ? new Date(thisYear, 0, 1) : null,
  )
  const advice = hasSalary
    ? recommendCard(
        {
          gross: yearEnd.gross1,
          spent: cardSpentTotal(yearEnd.spent1, cardFromApp[0]),
          kids: yearEnd.kidsTo === 1 ? Math.min(2, (profile.childNames ?? []).length) : 0,
          year: thisYear,
        },
        {
          gross: yearEnd.gross2,
          spent: cardSpentTotal(yearEnd.spent2, cardFromApp[1]),
          kids: yearEnd.kidsTo === 2 ? Math.min(2, (profile.childNames ?? []).length) : 0,
          year: thisYear,
        },
      )
    : null
  const cardLabel = !advice
    ? null
    : advice.winner === 1
      ? `${profile.member1Name} 카드`
      : advice.winner === 2
        ? `${profile.member2Name} 카드`
        : advice.winner === 'either'
          ? '어느 쪽이든 비슷해요'
          : '혜택 좋은 카드'

  return (
    <div className="rounded-card bg-card shadow-card">
      {/* ① 고백 */}
      <button
        onClick={() => navigate('/confess')}
        className="flex w-full items-center justify-between px-4 py-3 text-left active:bg-bg"
      >
        <span className="text-[14px] font-bold text-ink">
          {streak > 0 ? `🔥 ${streakText}` : '🎙️ 오늘의 소비 기록'}
          <span className={`ml-1.5 font-semibold ${confessedToday ? 'text-brand' : 'text-sub'}`}>
            {confessedToday
              ? '· 오늘 기록 끝'
              : streak > 0
                ? '· 오늘 기록 아직이에요'
                : '오늘 쓴 돈을 말하거나 적어 주세요'}
          </span>
        </span>
        <span className="flex shrink-0 items-center text-[13px] font-bold text-brand">
          기록하기 <ChevronRight size={15} />
        </span>
      </button>

      {/* ② 변동지출 게이지 */}
      {gauge && (
        <div className="border-t border-line px-4 py-3">
          {budget > 0 ? (
            <>
              <div className="mb-1.5 flex items-baseline justify-between">
                <span className="text-[12.5px] font-medium text-sub">
                  {isNow ? '이번 달' : formatYmKorean(thisYm)} 변동지출 ·{' '}
                  {settledPast ? '정산' : '기록 합계'}
                </span>
                <span className="tnum text-[12.5px] font-bold text-ink">
                  {/* 14,000원이 '1만원'으로 잘리면 기록한 사람이 갸웃한다 — 10만 밑은 원 단위 그대로 */}
                  {won(confessed)} <span className="font-medium text-cap">/ {won(budget)}</span>
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-line">
                <div
                  className={`h-full rounded-full transition-all ${over ? 'bg-danger' : 'bg-brand'}`}
                  style={{ width: `${Math.min(100, Math.round(ratio * 100))}%` }}
                />
              </div>
              <p className="mt-1.5 text-[11.5px] text-cap">
                {over
                  ? `예산보다 ${won(confessed - budget)} 넘었어요`
                  : isNow
                    ? `기록한 만큼 채워져요 · ${won(budget - confessed)} 남음`
                    : thisYm > nowYm
                      ? '아직 오지 않은 달이에요 · 예산만 보여요'
                      : `예산 안에서 ${won(budget - confessed)} 덜 썼어요`}
              </p>
            </>
          ) : (
            <button
              onClick={() => navigate('/budget', { state: { ym: thisYm } })}
              className="flex w-full items-center justify-between text-left"
            >
              <span className="text-[13px] font-medium text-sub">
                이번 달 예산을 먼저 세워 보세요. 기록이 게이지로 쌓여요
              </span>
              <ChevronRight size={15} className="shrink-0 text-cap" />
            </button>
          )}
        </div>
      )}

      {/* ③ 오늘 쓸 카드 */}
      <button
        onClick={() =>
          navigate('/year-end-tax', hasSalary ? { state: { year: thisYear } } : undefined)
        }
        className="flex w-full items-center justify-between border-t border-line px-4 py-3 text-left active:bg-bg"
      >
        {cardLabel ? (
          <>
            <span className="text-[14px] text-ink">
              {cardLog.state === 'ready' ? (
                <>
                  💳 오늘 긁을 땐 <b className="font-bold text-brand">{cardLabel}</b>
                </>
              ) : cardLog.state === 'loading' ? (
                '💳 올해 카드값을 불러오는 중이에요'
              ) : (
                '💳 올해 카드값을 못 불러왔어요'
              )}
            </span>
            <span className="flex shrink-0 items-center text-[12.5px] font-medium text-cap">
              {cardLog.state === 'ready' ? '왜?' : '보기'} <ChevronRight size={15} />
            </span>
          </>
        ) : (
          <>
            {/* 할 일(연봉 입력)을 앞세우지 않는다. 궁금한 것부터 묻고 방법은 아래 줄에 */}
            <span className="min-w-0">
              <span className="block text-[14px] font-bold text-ink">
                {profile.member1Name} 카드 vs {profile.member2Name} 카드
              </span>
              <span className="mt-0.5 block text-[12px] text-cap">
                연말정산 대비 · 연봉 두 개만 넣으면 유리한 쪽이 나와요
              </span>
            </span>
            <ChevronRight size={15} className="shrink-0 text-cap" />
          </>
        )}
      </button>
    </div>
  )
}
