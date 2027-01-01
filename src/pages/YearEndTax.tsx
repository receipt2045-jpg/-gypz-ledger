import PcColumns from '../components/PcColumns'
import PcShell from '../components/PcShell'
import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ChevronLeft, Info } from 'lucide-react'
import AmountInput from '../components/AmountInput'
import YearEndGuide from '../components/YearEndGuide'
import AssetPreview from '../components/AssetPreview'
import OlderRecordsNotice from '../components/OlderRecordsNotice'
import { useMemberCount } from '../lib/memberCount'
import { useLedgerStore } from '../lib/store'
import { useConfessionsSince } from '../lib/useConfessionsSince'
import { markStartSeen } from '../lib/startGuide'
import { START_LEDGER_EVENT } from '../components/PreviewBar'
import { memberStyle } from '../lib/memberColors'
import { abbreviateKRW, formatComma, formatWon } from '../lib/format'
import {
  cardSpentFromConfessions,
  cardSpentTotal,
  readYearEndInput,
  yearEndYear,
  recommendCard,
  saveYearEndInput,
  type MemberStatus,
  type YearEndInput as Saved,
} from '../lib/yearEndTax'

/**
 * 연말정산 — 맞벌이 부부의 '누구 카드로 쓸까' 판단.
 * 세무 신고를 대신하지 않는다. 방향만 잡아주고 자세한 건 상담으로 넘긴다.
 */
export default function YearEndTax() {
  // 시작 가이드 4단계 — 한 번 열어 보면 끝
  useEffect(() => markStartSeen('yearEnd'), [])
  const navigate = useNavigate()
  const { profile, confessions, sample } = useLedgerStore()
  const memberCount = useMemberCount()
  // 1~2월은 작년 연말정산을 하는 때라 작년 것을 먼저 (2027-01-02). 홈 '오늘 긁을 땐'에서 오면 올해 것
  const thisYear = new Date().getFullYear()
  const season = yearEndYear() < thisYear
  const asked = (useLocation().state as { year?: number } | null)?.year
  const [year, setYear] = useState(season && asked !== thisYear ? thisYear - 1 : thisYear)
  const past = year < thisYear
  const [v, setV] = useState<Saved>(() => readYearEndInput(String(year)))
  const switchYear = () => {
    const y = past ? thisYear : thisYear - 1
    setYear(y)
    setV(readYearEndInput(String(y)))
  }

  const names: [string, string] = [profile.member1Name, profile.member2Name]
  const set = (patch: Partial<Saved>) => setV(saveYearEndInput(String(year), patch))

  // 고백에 카드 주인을 남긴 만큼은 자동으로 더해진다 (직접 입력분과 합산)
  const [fromApp1, fromApp2] = useMemo(
    () => cardSpentFromConfessions(confessions, String(year)),
    [confessions, year],
  )
  const spent1 = cardSpentTotal(v.spent1, fromApp1)
  const spent2 = cardSpentTotal(v.spent2, fromApp2)

  const ready = v.gross1 > 0 && v.gross2 > 0
  // 비운 칸은 소비 기록으로 채우니 그해 1월 1일 기록부터 다 있어야 한다
  const cardLog = useConfessionsSince(
    ready && !(v.spent1 > 0 && v.spent2 > 0) ? new Date(year, 0, 1) : null,
  )
  const counted = ready && cardLog.state === 'ready'
  // 2026년 사용분부터 자녀를 기본공제로 올린 사람은 카드 공제 한도가 늘어난다 (2026-12-01)
  const kidCount = Math.min(2, (profile.childNames ?? []).length)
  const advice = useMemo(
    () =>
      recommendCard(
        { gross: v.gross1, spent: spent1, kids: v.kidsTo === 1 ? kidCount : 0, year },
        { gross: v.gross2, spent: spent2, kids: v.kidsTo === 2 ? kidCount : 0, year },
      ),
    [v.gross1, v.gross2, spent1, spent2, v.kidsTo, kidCount, year],
  )

  const savedTax = Math.round((advice.a.taxSaved + advice.b.taxSaved) / 1000) * 1000
  const winnerName = advice.winner === 1 ? names[0] : advice.winner === 2 ? names[1] : null

  return (
    <PcShell active="/monthly">
      <div className="min-h-screen bg-bg pb-16">
        <div className="mx-auto w-full max-w-app lg:max-w-[1040px] lg:px-5 lg:pt-5">
          {/* 헤더 */}
          <div className="flex items-center gap-1 px-3 pt-3">
            <button
              onClick={() => navigate(-1)}
              className="flex h-10 w-10 items-center justify-center rounded-full text-sub active:bg-line"
              aria-label="뒤로"
            >
              <ChevronLeft size={24} />
            </button>
            <h1 className="text-[18px] font-bold text-ink">연말정산 미리보기</h1>
          </div>

          <div className="space-y-4 px-5 pt-3">
            {/* PC: 왼쪽 입력, 오른쪽 결과 (2026-10-06) */}
            <PcColumns
              left={
                <>
                  <p className="text-[13.5px] leading-relaxed text-sub">
                    부부의 카드값은 <b className="text-ink">합쳐지지 않아요.</b> 각자 이름으로
                    계산되기 때문에, 누구 카드로 쓰는지에 따라 줄어드는 세금이 달라져요.
                  </p>

                  {season && (
                    <div className="flex items-center justify-between gap-3 rounded-card bg-card px-5 py-3.5 shadow-card">
                      <span className="text-[14px] font-bold text-ink">
                        {past ? `${year}년 연말정산이에요` : `${year}년에 쓰는 카드예요`}
                      </span>
                      <button
                        onClick={switchYear}
                        className="shrink-0 rounded-full border border-line bg-white px-3 py-1.5 text-[12.5px] font-bold text-sub active:bg-line"
                      >
                        {past ? '올해 것 보기' : '지난해 것 보기'}
                      </button>
                    </div>
                  )}

                  {/* 입력 */}
                  <div className="space-y-3 rounded-card bg-card px-5 py-4 shadow-card">
                    <h2 className="text-[15px] font-bold text-ink">
                      {past ? `${year}년 두 분의 연봉` : '두 분의 연봉'}
                    </h2>
                    <p className="-mt-1.5 text-[12px] text-cap">
                      세전 총급여예요. 대략이어도 괜찮아요.
                    </p>
                    {([0, 1] as const).map((i) => (
                      <div key={i} className="flex items-center gap-2.5">
                        <span
                          className={`w-14 shrink-0 rounded-full px-2 py-1 text-center text-[12px] font-bold ${
                            memberStyle((i + 1) as 1 | 2, profile).badge
                          }`}
                        >
                          {names[i]}
                        </span>
                        <AmountInput
                          className="flex-1"
                          value={i === 0 ? v.gross1 : v.gross2}
                          onChange={(n) => set(i === 0 ? { gross1: n } : { gross2: n })}
                          placeholder="예: 40,000,000"
                          askBelow={100_000}
                        />
                      </div>
                    ))}
                    {kidCount > 0 && (
                      <div className="pt-1">
                        <p className="text-[12.5px] font-semibold text-sub">
                          아이를 연말정산에 올리는 사람 (카드 공제 한도가 늘어요)
                        </p>
                        <div className="mt-1.5 flex gap-1.5">
                          {([0, 1, 2] as const).map((k) => (
                            <button
                              key={k}
                              type="button"
                              aria-pressed={(v.kidsTo ?? 0) === k}
                              onClick={() => set({ kidsTo: k })}
                              className={`flex-1 rounded-full border py-1.5 text-[12.5px] font-bold ${
                                (v.kidsTo ?? 0) === k
                                  ? 'border-brand bg-brand text-white'
                                  : 'border-line bg-white text-sub'
                              }`}
                            >
                              {k === 0 ? '모르겠어요' : names[k - 1]}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </>
              }
              right={
                <>
                  {ready && (
                    <>
                      {/* 올해 쓴 금액 (선택) */}
                      <div className="space-y-3 rounded-card bg-card px-5 py-4 shadow-card">
                        <h2 className="text-[15px] font-bold text-ink">
                          {past ? `${year}년에` : '올해'} 각자 카드로 쓴 돈
                        </h2>
                        <p className="-mt-1.5 text-[12px] text-cap">
                          {past
                            ? '1·2월은 지난해에 쓴 돈으로 정산해요. 카드사 앱에서 본 금액을 넣으면 더 정확해져요.'
                            : '아직 모르면 비워 두세요. 넣으면 더 정확해져요.'}
                        </p>
                        {([0, 1] as const).map((i) => (
                          <div key={i} className="flex items-center gap-2.5">
                            <span
                              className={`w-14 shrink-0 rounded-full px-2 py-1 text-center text-[12px] font-bold ${
                                memberStyle((i + 1) as 1 | 2, profile).badge
                              }`}
                            >
                              {names[i]}
                            </span>
                            <AmountInput
                              className="flex-1"
                              value={i === 0 ? v.spent1 : v.spent2}
                              onChange={(n) => set(i === 0 ? { spent1: n } : { spent2: n })}
                              askBelow={10_000}
                            />
                          </div>
                        ))}
                        {counted && fromApp1 + fromApp2 > 0 && (
                          <p className="px-1 text-[12px] leading-relaxed text-cap">
                            비워 두면 소비 기록으로 쌓인 카드값으로 계산해요 ·{' '}
                            <span className="tnum font-semibold text-sub">
                              {names[0]} {formatComma(fromApp1)}원 · {names[1]}{' '}
                              {formatComma(fromApp2)}원
                            </span>
                          </p>
                        )}
                      </div>

                      <OlderRecordsNotice state={cardLog.state} onRetry={cardLog.retry} />
                    </>
                  )}

                  {counted && (
                    <>
                      {/* 결론 */}
                      <div className="rounded-card bg-brand px-5 py-5 text-white shadow-cta">
                        <p className="text-[13px] font-semibold text-white/80">
                          {past ? `${year}년에 쓴 카드로` : '지금은'}
                        </p>
                        <p className="mt-1 text-[22px] font-extrabold leading-snug">
                          {past
                            ? savedTax > 0
                              ? `세금이 약 ${formatWon(savedTax)} 줄어요`
                              : '줄어드는 세금이 없어요'
                            : advice.winner === 'none'
                              ? '카드 혜택 좋은 쪽으로'
                              : advice.winner === 'either'
                                ? '어느 쪽이든 비슷해요'
                                : `${winnerName} 카드로 쓰는 게 유리해요`}
                        </p>
                        <p className="mt-2 text-[13.5px] leading-relaxed text-white/85">
                          {past
                            ? savedTax > 0
                              ? '두 분 몫을 더한 금액이에요.'
                              : '쓴 돈이 문턱을 넘지 않았어요. 카드사 앱에서 본 금액을 넣으면 더 정확해져요.'
                            : advice.reason}
                        </p>
                      </div>

                      {/* 각자 상태 */}
                      <div className="space-y-3">
                        {([advice.a, advice.b] as MemberStatus[]).map((s, i) => (
                          <div key={i} className="rounded-card bg-card px-5 py-4 shadow-card">
                            <div className="mb-2 flex items-center justify-between">
                              <span
                                className={`rounded-full px-2 py-1 text-[12px] font-bold ${
                                  memberStyle((i + 1) as 1 | 2, profile).badge
                                }`}
                              >
                                {names[i]}
                              </span>
                              <span className="text-[12px] font-medium text-cap">
                                세율 약 {Math.round(s.rate * 100)}%
                              </span>
                            </div>
                            {/* 숫자 두 줄 대신 막대 하나 — 문턱까지 얼마나 왔는지 한눈에 (2026-12-14 가독성) */}
                            <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                              <span className="text-sub">
                                문턱 <b className="tnum text-ink">{abbreviateKRW(s.threshold)}</b>
                              </span>
                              <span className="tnum text-cap">{abbreviateKRW(s.spent)} 썼어요</span>
                            </div>
                            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-line">
                              <div
                                className={`h-full rounded-full ${s.cleared ? 'bg-brand' : 'bg-brand/50'}`}
                                style={{
                                  width: `${s.threshold > 0 ? Math.min(100, (s.spent / s.threshold) * 100) : 100}%`,
                                }}
                              />
                            </div>
                            {s.cleared ? (
                              <>
                                <Row
                                  label="문턱을 넘었어요 · 줄어드는 세금"
                                  value={`약 ${formatWon(Math.round(s.taxSaved / 1000) * 1000)}`}
                                  good
                                />
                                {s.limitReached && (
                                  <p className="text-[12.5px] font-medium text-amber-600">
                                    공제 한도({abbreviateKRW(s.limit)})를 채웠어요.
                                    {!past && ' 더 써도 공제는 안 늘어요.'}
                                  </p>
                                )}
                              </>
                            ) : (
                              <p className="mt-2 text-[13.5px] text-sub">
                                {past ? '문턱까지 ' : ''}
                                <b className="tnum text-ink">{abbreviateKRW(s.remaining)}</b>{' '}
                                {past ? '모자랐어요' : '더 쓰면 공제가 시작돼요'}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>

                      {/* 계산 설명은 두 카드에 똑같이 붙어 있었다 — 하나로 접어 둔다 */}
                      {(advice.a.cleared || advice.b.cleared) && (
                        <details className="group rounded-card bg-card px-5 py-3.5 shadow-card">
                          <summary className="cursor-pointer list-none text-[13px] font-semibold text-sub [&::-webkit-details-marker]:hidden">
                            줄어드는 세금은 이렇게 계산했어요{' '}
                            <span className="text-cap group-open:hidden">▾</span>
                          </summary>
                          <p className="mt-2 text-[12.5px] leading-relaxed text-cap">
                            문턱을 넘은 돈의 15%(신용카드 기준)를 소득에서 빼 주는 공제예요.
                            돌려받는 돈은 그 금액 × 세율 + 지방세 10%에서, 직장인이면 자동으로 빼
                            주는 근로소득세액공제가 같이 줄어드는 몫을 뺀 금액이에요.
                          </p>
                        </details>
                      )}

                      {/* 면책 + 다음 단계 */}
                      <div className="rounded-card bg-bg px-4 py-3">
                        <p className="flex gap-1.5 text-[12px] leading-relaxed text-cap">
                          <Info size={14} className="mt-px shrink-0" />
                          <span>
                            참고용 계산이에요. 부양가족·의료비·연금저축까지 넣으면 결과가 달라질 수
                            있어요. 실제 신고는 국세청 홈택스 자료를 기준으로 하세요.
                          </span>
                        </p>
                      </div>
                    </>
                  )}

                  {!ready && (
                    <p className="py-6 text-center text-[13px] text-cap">
                      두 분의 연봉을 넣으면 바로 나와요
                    </p>
                  )}
                </>
              }
            />

            {/* 계산기 아래 안내 — 예전 연말정산 카드 자료를 합침 (2026-12-14) */}
            <YearEndGuide />

            {/* 맨 아래 — 우리 부부 가계부 쓰기 (2026-12-14 결영) */}
            {/* 맨 아래 — 다른 부부들이 쓰고 있다 + 자산 한눈에 화면 (2026-12-14 결영: 소비 기록 말고 이걸로) */}
            <section className="rounded-card border-[1.5px] border-brand bg-white px-5 py-5">
              {memberCount !== null && (
                <p className="text-[13px] font-bold text-brand">
                  지금 <span className="tnum">{memberCount.toLocaleString('ko-KR')}</span>명이 함께
                  쓰고 있어요
                </p>
              )}
              <h2 className="mt-1 text-[18px] font-extrabold leading-snug text-ink">
                다른 부부들은 우리집 자산을 이렇게 한눈에 봐요
              </h2>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-sub">
                카드값은 적을 때마다 이 계산기에 저절로 모이고, 통장·집·대출은 한 화면에 모여요.
              </p>
              <AssetPreview />
              <button
                onClick={() =>
                  sample ? window.dispatchEvent(new Event(START_LEDGER_EVENT)) : navigate('/assets')
                }
                className="mt-4 h-12 w-full rounded-btn bg-brand text-[15px] font-bold text-white shadow-cta active:bg-brand-dark"
              >
                {sample ? '우리 부부 가계부 만들기' : '우리집 자산 보러 가기'}
              </button>
              {sample && (
                <p className="mt-2 text-center text-[12px] text-cap">
                  로그인 없이 바로 써 볼 수 있어요
                </p>
              )}
            </section>
          </div>
        </div>
      </div>
    </PcShell>
  )
}

function Row({ label, value, good }: { label: string; value: string; good?: boolean }) {
  return (
    <div className="flex items-center justify-between py-1">
      <span className="text-[13.5px] text-sub">{label}</span>
      <span className={`tnum text-[14px] font-bold ${good ? 'text-brand' : 'text-ink'}`}>
        {value}
      </span>
    </div>
  )
}
