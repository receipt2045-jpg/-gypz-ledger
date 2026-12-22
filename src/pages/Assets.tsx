import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Pencil } from 'lucide-react'
import AssetGlance, { type EditTarget } from '../components/AssetGlance'
import Card from '../components/Card'
import StockJournalCard from '../components/StockJournalCard'
import ChildMoneyCard from '../components/ChildMoneyCard'
import { useLedgerStore } from '../lib/store'
import { netWorthOf, resolveSnapshot } from '../lib/carryover'
import { useFxRates } from '../lib/fx'
import { abbreviateKRW, currentYm, formatYmKorean } from '../lib/format'
import { computeRoadmap, roadmapInput } from '../lib/roadmap'
import { isOwned } from '../lib/assetGlance'
import { assetTrend } from '../lib/assetTrend'

/**
 * 자산 탭 — 한 화면에 담아 캡처 한 장으로 보이게 (2026-10-05).
 *
 * 예전 '자세히'(목표 카드·순자산 차트·도넛·계좌 카드)는 뺐다. 길이가 폰 세 장이 넘어
 * 한눈에 안 들어왔다. 함께 = 전체 자산 기준 그래프, 사람을 고르면 엑셀처럼 칸 나눈 표.
 * 고치기는 오른쪽 위 연필 → 자산 등록 화면.
 *
 * 자산 로드맵 입구는 설정에서 여기로 옮겼다(2026-10-06) — 캡처 칸(기준 날짜 줄) 아래에 둬서 캡처엔 안 찍힌다.
 *
 * 2026-11-17 의견: 자산 구성을 맨 위로, 주식 일지·아이 통장은 그 아래로.
 * 카드·이름·표 줄·흐름 그래프의 달 — 어디를 눌러도 그 자리를 고치러 간다.
 */
export default function Assets() {
  const navigate = useNavigate()
  // 자산 등록에서 '저장하기'로 왔으면 저장됐다고 잠깐 알려 준다 (2026-11-19 점검: 아무 말 없이 돌아왔다)
  const location = useLocation()
  const [savedMsg, setSavedMsg] = useState(
    () => !!(location.state as { saved?: boolean } | null)?.saved,
  )
  useEffect(() => {
    if (!savedMsg) return
    const t = setTimeout(() => setSavedMsg(false), 3000)
    return () => clearTimeout(t)
  }, [savedMsg])
  const { snapshots, profile } = useLedgerStore()
  const rates = useFxRates()
  // 외화 항목은 실시간 환율로 원화 환산 (현재 화면 기준).
  // 전체 자산 흐름 — 기록한 달부터 최근 12개월까지 (2026-11-17: 지난달도 눌러서 보게)
  const { latestYm, items, series } = assetTrend(snapshots, profile, rates)

  const childNames = profile.childNames ?? []
  const owners = [profile.member1Name, profile.member2Name, '공동', ...childNames]
  // 아이 이름 자산 (2026-10-27 아이 통장 카드) — 빚은 빼고
  const childAssets = Object.fromEntries(
    childNames.map((n) => [
      n,
      items
        .filter((it) => it.owner === n)
        .reduce((a, it) => a + (it.kind === 'debt' ? -it.amount : it.amount), 0),
    ]),
  )

  // 누구 것을 볼지 — 항목이 있는 사람만 버튼으로 (빈 화면을 눌러보게 만들지 않는다)
  const ALL = '함께'
  const [tab, setTab] = useState(ALL)
  const ownerTabs = owners.filter((name) => items.some((it) => isOwned(it.owner, name)))
  const showTabs = items.length > 0 && ownerTabs.length > 1
  const picked = showTabs && tab !== ALL ? tab : null

  // 눌러서 고치기 — 지난달은 그 달을, 아니면 자산 등록 화면이 늘 고치던 달을
  const edit = (to: EditTarget) => navigate('/asset-setup', { state: to })

  // 로드맵 카드 한 줄 — 홈 10년 목표 카드·로드맵 화면과 같은 계산 (지금 달 기준)
  const reachYm = useMemo(() => {
    const now = currentYm()
    const input = roadmapInput(profile, netWorthOf(resolveSnapshot(snapshots, now)), now)
    return input.target > 0 && input.monthlySaving > 0 ? computeRoadmap(input).reachYm : null
  }, [profile, snapshots])

  return (
    <div className="animate-fade-up space-y-4">
      <header className="flex items-center justify-between gap-2 px-1 pt-2">
        {/* 자산 탭을 아래 메뉴에서 내렸다 — 홈 '순자산' 카드로 들어오므로 홈으로 돌아가는 길 (2026-12-21) */}
        <h1 className="flex items-center gap-1 text-[18px] font-bold text-ink">
          <button
            onClick={() => navigate('/')}
            aria-label="홈으로"
            className="-ml-1.5 flex h-8 w-8 items-center justify-center rounded-full text-sub active:bg-line lg:hidden"
          >
            <ChevronLeft size={22} />
          </button>
          우리집 자산
          {savedMsg && (
            <span role="status" className="ml-2 text-[12.5px] font-semibold text-brand">
              저장했어요
            </span>
          )}
        </h1>
        <button
          onClick={() => navigate('/asset-setup')}
          className="flex items-center gap-1 rounded-full bg-brand/10 px-3 py-1.5 text-[12px] font-bold text-brand active:bg-brand/20"
        >
          <Pencil size={12} /> 등록·수정
        </button>
      </header>

      {/* 의견 7건(9-30~12-08): "쓴 돈이 자산에서 저절로 빠지나요?", "자산 탭 작성 기준을 모르겠어요" */}
      <p className="-mt-2 px-1 text-[12.5px] leading-relaxed text-sub">
        한 달에 한 번, 통장에 남은 돈을 그대로 적어 주세요. 이미 쓴 돈이 빠진 금액이라 소비 기록은
        여기서 또 빼지 않아요
      </p>

      {items.length === 0 && (
        <Card onClick={() => navigate('/asset-setup')}>
          <p className="text-[15px] font-bold text-ink">아직 등록된 자산이 없어요</p>
          <p className="mt-1 text-[13px] text-sub">통장별 금액을 남편·아내 각자 넣어 주세요</p>
        </Card>
      )}

      {showTabs && (
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5">
          {[ALL, ...ownerTabs].map((name) => (
            <button
              key={name}
              onClick={() => setTab(name)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-bold transition-colors ${
                tab === name ? 'bg-ink text-white' : 'bg-card text-sub shadow-card active:bg-line'
              }`}
            >
              {name}
            </button>
          ))}
        </div>
      )}

      <AssetGlance
        items={items}
        picked={picked}
        owners={owners}
        ym={latestYm}
        series={series}
        pc
        onEdit={edit}
      />

      <button
        onClick={() => navigate('/roadmap')}
        className="flex w-full items-center gap-3 rounded-card border-[1.5px] border-brand bg-white px-4 py-3.5 text-left shadow-card active:bg-bg"
      >
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-[19px]"
          aria-hidden
        >
          🗺️
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-bold text-ink">자산 로드맵</span>
          <span className="mt-0.5 block text-[12.5px] text-sub">
            {profile.targetNetWorth > 0
              ? `목표 ${abbreviateKRW(profile.targetNetWorth)}${
                  reachYm ? ` · 지금 속도면 ${formatYmKorean(reachYm)}` : ''
                }`
              : '목표를 정하면 연도별 도달 시점을 보여 줘요'}
          </span>
        </span>
        <ChevronRight size={18} className="shrink-0 text-cap" />
      </button>

      {/* 주식 일지 (2026-10-25) — 종목별 매매 기록, 부부가 같이 */}
      <StockJournalCard />
      {/* 아이 통장 (2026-10-27) — 아이 앞으로 들어온 돈·증여 기록. 자산 구성 아래로 (2026-11-17) */}
      <ChildMoneyCard childAssets={childAssets} />
    </div>
  )
}
