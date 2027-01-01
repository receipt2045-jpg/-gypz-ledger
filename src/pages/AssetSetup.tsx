import { useState } from 'react'
import PcShell from '../components/PcShell'
import { displayOwner } from '../lib/assetOwner'
import { useLocation, useNavigate } from 'react-router-dom'
import { Baby, ChevronLeft, ChevronRight, UserRound } from 'lucide-react'
import AssetEditor from '../components/AssetEditor'
import QuickAssets from '../components/QuickAssets'
import { useLedgerStore } from '../lib/store'
import * as db from '../lib/db'
import { assetEditYm, genId, mergeAssets, netWorthOf, resolveSnapshot } from '../lib/carryover'
import { memberStyle } from '../lib/memberColors'
import { abbreviateKRW, formatYmKorean } from '../lib/format'
import type { AssetItem } from '../types'

/**
 * 자산 등록·수정 플로우 — 어떤 통장에 얼마 있는지 남편/아내가 각자 입력.
 * 정산과 별개로 언제든 진입 가능 (홈 빈 상태 카드 · 자산 탭에서).
 */
export default function AssetSetup() {
  const navigate = useNavigate()
  const location = useLocation()
  const { ledgers, snapshots, profile, memberNo, saveSnapshot } = useLedgerStore()

  // 자산 탭에서 어디를 눌렀는지 (2026-11-17) — 누구 것 · 어느 항목 · 지난달이면 그 달
  const nav =
    (location.state as {
      owner?: string
      focusId?: string
      focusName?: string
      ym?: string
    } | null) ?? {}
  const [ym] = useState(() => nav.ym ?? assetEditYm(ledgers, snapshots))
  // 지난달을 고치러 왔으면 어느 달인지 위에 적어 둔다
  const monthNote = nav.ym ? `${formatYmKorean(nav.ym)} 자산을 고쳐요 · ` : ''
  // 화면을 열 때의 원본 — 저장할 때 '내가 지운 것'과 '배우자가 그사이 추가한 것'을 가르는 기준
  const [baseline] = useState<AssetItem[]>(() => resolveSnapshot(snapshots, ym).items)
  const [assets, setAssets] = useState<AssetItem[]>(() => baseline.map((it) => ({ ...it })))

  const memberNames: [string, string] = [profile.member1Name, profile.member2Name]
  const childNames = profile.childNames ?? []

  // 자산 탭 카드에서 넘어온 경우 그 소유자를 바로 선택 (공동은 로그인 구성원 편집기로)
  const initSel = () => {
    const owner = nav.owner
    if (!owner) return null
    if (owner === '공동') return memberNames[(memberNo ?? 1) - 1]
    return owner // 부부 또는 자녀 이름
  }
  // 선택된 소유자 이름 (부부 또는 자녀)
  const [selName, setSelName] = useState<string | null>(initSel)
  const isChild = selName ? childNames.includes(selName) : false

  const setAmount = (id: string, amount: number) =>
    setAssets((prev) => prev.map((it) => (it.id === id ? { ...it, amount } : it)))
  const setNote = (id: string, note: string) =>
    setAssets((prev) => prev.map((it) => (it.id === id ? { ...it, note: note || undefined } : it)))
  const updateAsset = (id: string, patch: Partial<Omit<AssetItem, 'id'>>) =>
    setAssets((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)))
  const addAsset = (asset: Omit<AssetItem, 'id'>) =>
    setAssets((prev) => [...prev, { ...asset, id: genId() }])
  const removeAsset = (id: string) => setAssets((prev) => prev.filter((it) => it.id !== id))

  /**
   * 저장 — 서버 최신본과 3-way 병합한다.
   *
   * 이 화면의 assets는 진입 시점 스냅샷이라, 그사이 배우자가 다른 기기에서
   * 자산을 추가했으면 통째로 덮어써서 없애버린다. baseline과 비교해
   * '배우자가 새로 넣은 것'은 남기고 '내가 지운 것'만 뺀다.
   */
  const persist = async () => {
    let server = baseline
    const hid = useLedgerStore.getState().householdId
    if (hid) {
      try {
        server = (await db.fetchSnapshot(hid, ym))?.items ?? baseline
      } catch {
        // 오프라인 등으로 못 읽으면 로컬 기준으로 저장
      }
    }
    saveSnapshot({ ym, items: mergeAssets(server, baseline, assets) })
  }

  // 뒤로 갈 때도 저장한다 — '저장하기'를 안 누르고 나가면 지운 게 없던 일이 됐다
  const saveAndBack = () => {
    void persist()
    setSelName(null)
  }

  const save = () => {
    void persist()
    navigate('/assets', { state: { saved: true } })
  }

  // 자산을 한 번도 안 적은 집 — 처음엔 대략 총액 세 칸만 (2026-12-12, components/QuickAssets)
  const [quick, setQuick] = useState(
    () =>
      !nav.owner && !nav.ym && baseline.length === 0 && !snapshots.some((s) => s.items.length > 0),
  )
  if (quick) {
    return (
      <Frame>
        <Header
          onBack={() => navigate(-1)}
          title="자산 등록"
          subtitle="대략이어도 순자산이 바로 나와요"
        />
        <QuickAssets
          onDetail={() => setQuick(false)}
          onSave={(items) => {
            saveSnapshot({ ym, items: mergeAssets(baseline, baseline, items) })
            navigate('/assets', { state: { saved: true } })
          }}
        />
      </Frame>
    )
  }

  // ── 구성원 선택 (부부 + 자녀) ─────────────
  if (!selName) {
    return (
      <Frame>
        <Header
          onBack={() => navigate(-1)}
          title="자산 등록"
          subtitle={`${monthNote}어떤 통장에 얼마 있는지 확인해 봐요`}
        />
        <div className="flex-1 space-y-3 px-5 pt-4">
          {([1, 2] as const).map((m) => {
            const count = assets.filter(
              (a) => a.owner === memberNames[m - 1] || displayOwner(a.owner, profile) === '공동',
            ).length
            return (
              <button
                key={m}
                onClick={() => setSelName(memberNames[m - 1])}
                className="flex w-full items-center gap-4 rounded-card bg-card px-5 py-5 text-left shadow-card transition-transform active:scale-[0.98]"
              >
                <div
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${
                    memberStyle(m, profile).avatar
                  }`}
                >
                  <UserRound size={24} />
                </div>
                <div className="flex-1">
                  <p className="text-[17px] font-bold text-ink">
                    {memberNames[m - 1]}
                    {memberNo === m && (
                      <span className="ml-1.5 rounded-full bg-bg px-2 py-0.5 text-[11px] font-semibold text-sub">
                        나
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 text-[13px] text-sub">
                    {count > 0
                      ? `등록된 계좌 ${count}개 · 수정할 수 있어요`
                      : '아직 등록한 계좌가 없어요'}
                  </p>
                </div>
                <ChevronRight size={20} className="text-cap" />
              </button>
            )
          })}

          {/* 자녀 카드 — 설정 > 부부 정보에서 자녀를 추가하면 나타나요 */}
          {childNames.map((c) => {
            const count = assets.filter((a) => a.owner === c).length
            return (
              <button
                key={c}
                onClick={() => setSelName(c)}
                className="flex w-full items-center gap-4 rounded-card bg-card px-5 py-5 text-left shadow-card transition-transform active:scale-[0.98]"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-600">
                  <Baby size={24} />
                </div>
                <div className="flex-1">
                  <p className="text-[17px] font-bold text-ink">{c}</p>
                  <p className="mt-0.5 text-[13px] text-sub">
                    {count > 0
                      ? `등록된 계좌 ${count}개 · 수정할 수 있어요`
                      : '아직 등록한 계좌가 없어요'}
                  </p>
                </div>
                <ChevronRight size={20} className="text-cap" />
              </button>
            )
          })}

          <p className="px-1 pt-2 text-[12px] leading-relaxed text-cap">
            각자 자기 통장과 공동 통장을 입력하면 우리집 순자산이 계산돼요.
            {childNames.length === 0 &&
              ' 자녀 통장은 설정 > 부부 정보에서 자녀를 추가하면 관리할 수 있어요.'}
          </p>
        </div>
      </Frame>
    )
  }

  // ── 자산 입력 ─────────────────────────────
  // 부부: 본인 + 공동 + 자녀 계좌 / 자녀 선택 시: 그 자녀 계좌만
  const visibleAssets = isChild
    ? assets.filter((a) => a.owner === selName)
    : assets.filter(
        (a) =>
          displayOwner(a.owner, profile) === '공동' ||
          a.owner === selName ||
          childNames.includes(a.owner!),
      )
  const netWorth = netWorthOf({ ym, items: assets })
  // 누른 항목 — 같은 id가 없으면(앞달에서 이어 온 달) 같은 이름으로
  const focusId =
    visibleAssets.find((a) => a.id === nav.focusId)?.id ??
    visibleAssets.find((a) => a.name === nav.focusName)?.id

  return (
    <Frame>
      <Header
        onBack={saveAndBack}
        title="자산 등록"
        subtitle={
          monthNote +
          (isChild
            ? `${selName} · 자녀 앞으로 모아둔 통장을 입력해요`
            : `${selName} · 내 통장과 공동 통장을 입력해요`)
        }
      />
      <div className="flex-1 px-5 pb-[calc(8rem+env(safe-area-inset-bottom))]">
        <AssetEditor
          assets={visibleAssets}
          ownerOptions={['공동', ...memberNames, ...childNames]}
          defaultOwner={selName}
          focusId={focusId}
          onChange={setAmount}
          onNote={setNote}
          onUpdate={updateAsset}
          onAdd={addAsset}
          onRemove={removeAsset}
        />
      </div>
      <div className="fixed bottom-0 left-1/2 z-20 w-full max-w-app -translate-x-1/2 border-t border-line/60 bg-bg/95 px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur lg:left-[calc(50%+110px)] lg:max-w-[720px]">
        <p className="mb-2 text-center text-[12px] text-sub">
          우리집 순자산 <b className="tnum text-ink">{abbreviateKRW(netWorth)}</b>
        </p>
        <button
          onClick={save}
          className="h-14 w-full rounded-btn bg-brand text-[16px] font-bold text-white shadow-cta active:bg-brand-dark"
        >
          저장하기
        </button>
      </div>
    </Frame>
  )
}

function Frame({ children }: { children: React.ReactNode }) {
  // PC: 왼쪽 메뉴 + 가운데 720px (2026-10-06)
  return (
    <PcShell active="/">
      <div className="flex min-h-screen justify-center bg-frame lg:bg-bg">
        <div className="relative flex min-h-screen w-full max-w-app flex-col bg-bg shadow-[0_0_60px_rgba(0,0,0,0.06)] lg:max-w-[720px] lg:shadow-none">
          {children}
        </div>
      </div>
    </PcShell>
  )
}

function Header({
  onBack,
  title,
  subtitle,
}: {
  onBack: () => void
  title: string
  subtitle: string
}) {
  return (
    <div className="sticky top-0 z-20 bg-bg px-5 pb-4 pt-4">
      <button onClick={onBack} className="mb-3 text-ink active:opacity-60" aria-label="뒤로">
        <ChevronLeft size={26} />
      </button>
      <h1 className="text-[24px] font-extrabold text-ink">{title}</h1>
      <p className="mt-1 text-[14px] text-sub">{subtitle}</p>
    </div>
  )
}
