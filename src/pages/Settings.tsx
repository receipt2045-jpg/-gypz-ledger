import MonthStartPicker from '../components/MonthStartPicker'
import SiteFooter from '../components/SiteFooter'
import PcColumns from '../components/PcColumns'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import ThemePicker from '../components/ThemePicker'
import HomeCatsPicker from '../components/HomeCatsPicker'
import {
  Copy,
  Check,
  ChevronRight,
  Download,
  KeyRound,
  LogOut,
  Share2,
  Upload,
  RotateCcw,
  Trash2,
  X,
  Plus,
} from 'lucide-react'
import Card from '../components/Card'
import PasswordInput, { hasHangul } from '../components/PasswordInput'
import FeedbackCard from '../components/FeedbackCard'
import { LOGIN_EVENT } from '../components/PreviewBar'
import { shareInvite } from '../lib/invite'
import InviteQr from '../components/InviteQr'
import { saveFile } from '../lib/native'
import { marketingConsentOf, setMarketingConsent } from '../lib/marketing'
import { listRequests } from '../lib/reportAdmin'
import { useLedgerStore } from '../lib/store'
import { supabase } from '../lib/supabase'
import * as db from '../lib/db'
import { amIStaff } from '../lib/qna'
import { deleteMyAccount, signOutEverywhere } from '../lib/db'
import { deleteMyPushData } from '../lib/pushPrefs'
import NotificationSettings from '../components/NotificationSettings'
import { AppInstallButton } from '../components/AppInstall'
import { installHidden } from '../lib/appInstall'
import AutoLogSettings from '../components/AutoLogSettings'
import { forgetPushToken } from '../lib/pushNative'
import { forgetPaymentAlerts } from '../lib/paymentAlerts'
import { COLOR_STYLE, MEMBER_COLORS, memberColor, type MemberColor } from '../lib/memberColors'
import { GROUP_LABEL, GROUP_ORDER, visibleCategories } from '../lib/constants'
import type { AppData, CategoryGroup } from '../types'

const ADMIN_EMAIL = 'receipt2045@gmail.com'

export default function Settings() {
  const {
    profile,
    categories: allCategories,
    inviteCode,
    memberNo,
    updateProfile,
    swapMembers,
    addCategory,
    removeCategory,
    refreshCategories,
    resetData,
    importData,
    exportData,
  } = useLedgerStore()
  const guest = useLedgerStore((s) => s.guest)
  // 아이 없는 집엔 아동수당·용돈 수입 항목을 숨긴다
  const categories = useMemo(
    () => visibleCategories(allCategories, profile.childNames),
    [allCategories, profile.childNames],
  )
  const navigate = useNavigate()
  const fileRef = useRef<HTMLInputElement>(null)
  const [copied, setCopied] = useState(false)
  const [swapOpen, setSwapOpen] = useState(false)
  const [swapping, setSwapping] = useState(false)
  const [newChild, setNewChild] = useState('')
  const [deleting, setDeleting] = useState(false)
  // 운영자 메뉴는 운영자 계정에만 노출 (실제 권한 검증은 서버에서)
  const [isAdmin, setIsAdmin] = useState(false)
  // 아직 손대지 않은 리포트 신청 건수 — 들어온 걸 모르고 지나치지 않게
  const [newRequests, setNewRequests] = useState(0)
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const admin = data.user?.email?.toLowerCase() === ADMIN_EMAIL
      setIsAdmin(admin)
      if (!admin) return
      listRequests()
        .then((rs) =>
          setNewRequests(rs.filter((r) => r.status === 'requested' && !r.revoked_at).length),
        )
        .catch(() => {
          /* 실패해도 설정 화면은 그대로 */
        })
    })
  }, [])

  const withdraw = async () => {
    if (
      !confirm(
        '정말 탈퇴할까요? 내 계정과 모든 가계부·자산·소비 기록 데이터가 삭제되며 되돌릴 수 없어요.\n\n(배우자가 함께 쓰고 있다면, 배우자 데이터는 유지됩니다)',
      )
    )
      return
    setDeleting(true)
    try {
      await forgetPushToken()
      await forgetPaymentAlerts()
      // 서버의 푸시 토큰·설정·기록 삭제 — 웹에서 탈퇴해도 폰에 토큰이 남아 있을 수 있어 앱 여부와 상관없이 부른다. 실패해도 탈퇴는 계속
      await deleteMyPushData().catch((err) => console.warn('[push] 푸시 데이터 삭제 실패', err))
      await deleteMyAccount()
      // 계정이 이미 지워져 서버 로그아웃은 실패한다 — 이 기기의 로그인만 지운다
      await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined)
      alert('탈퇴가 완료됐어요. 그동안 고마웠어요.')
    } catch (err) {
      setDeleting(false)
      alert(`탈퇴에 실패했어요: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  const childNames = profile.childNames ?? []
  const addChild = () => {
    const name = newChild.trim()
    if (!name || childNames.includes(name)) return
    updateProfile({ childNames: [...childNames, name] })
    // 아이를 처음 등록하면 아동수당·지원금, 용돈·선물 수입 항목을 넣는다
    useLedgerStore.getState().ensureIncomeCategories()
    setNewChild('')
  }
  const removeChild = (name: string) =>
    updateProfile({ childNames: childNames.filter((c) => c !== name) })

  const copyInvite = async () => {
    if (!inviteCode) return
    try {
      await navigator.clipboard.writeText(inviteCode)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      alert(`초대 코드: ${inviteCode}`)
    }
  }

  // 초대 카드 제목에 부를 이름 — 내가 구성원 1이면 2의 이름 (2026-12-14)
  const spouseName =
    (memberNo === 2 ? profile.member1Name : memberNo === 1 ? profile.member2Name : '') || '배우자'

  // 코드만 복사하면 사용자가 안내 문구를 직접 써야 한다. 문구까지 담아 보낸다.
  const [invited, setInvited] = useState(false)
  const sendInvite = async () => {
    if (!inviteCode) return
    const r = await shareInvite(inviteCode)
    if (r === 'failed') return alert(`초대 코드: ${inviteCode}`)
    setInvited(true)
    setTimeout(() => setInvited(false), 2000)
  }
  const [newCat, setNewCat] = useState<Record<CategoryGroup, string>>({
    income: '',
    saving: '',
    investment: '',
    fixed: '',
    variable: '',
  })
  const [catError, setCatError] = useState<{ group: CategoryGroup; text: string } | null>(null)
  const submitCategory = (g: CategoryGroup) => {
    const name = newCat[g].trim()
    const r = addCategory(g, name)
    if (r === 'added') {
      setNewCat((s) => ({ ...s, [g]: '' }))
      setCatError(null)
    } else {
      setCatError({
        group: g,
        text:
          r === 'exists'
            ? `'${name}'은 이미 있어요.`
            : `'${name}'은 이미 ${GROUP_LABEL[r]}에 있어요. 다른 이름으로 적어 주세요.`,
      })
    }
  }
  // 배우자·다른 기기에서 추가한 카테고리까지 보이게 — 들어올 때 서버 최신으로
  useEffect(() => {
    void refreshCategories()
  }, [refreshCategories])

  // 백업 파일 — 소비 기록 전부를 같이 담고, 끝나면 알려 준다 (2026-11-19 점검: 기록이 빠지고 아무 말이 없었다)
  const [exportMsg, setExportMsg] = useState('')
  const handleExport = async () => {
    const data = exportData()
    const hid = useLedgerStore.getState().householdId
    if (hid) {
      try {
        data.confessions = await db.fetchAllConfessions(hid)
      } catch {
        alert('소비 기록을 다 읽지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.')
        return
      }
    }
    const name = `moabuli-backup-${new Date().toLocaleDateString('sv-SE')}.json`
    const r = await saveFile(
      new File([JSON.stringify(data, null, 2)], name, { type: 'application/json' }),
    )
    if (r === 'failed') alert('파일을 저장하지 못했어요. 다시 시도해 주세요.')
    else {
      setExportMsg(
        `${name} 파일로 저장했어요 · 소비 기록 ${(data.confessions ?? []).length}건 포함`,
      )
      setTimeout(() => setExportMsg(''), 4000)
    }
  }

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result)) as AppData
        if (!data.profile || !Array.isArray(data.ledgers)) throw new Error('형식 오류')
        // 지금 가계부를 통째로 바꾸는 일이라 한 번 묻는다 (2026-11-19 점검)
        if (
          !window.confirm(
            data.confessions
              ? '지금 가계부가 이 파일 내용으로 통째로 바뀌어요. 계속할까요?'
              : '정산·자산·비정기 지출이 이 파일 내용으로 바뀌어요. 소비 기록은 지금 것을 그대로 둬요. 계속할까요?',
          )
        )
          return
        importData(data)
        alert('가져오기 완료!')
      } catch {
        alert('올바른 백업 파일이 아니에요.')
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  const handleReset = () => {
    if (confirm('모든 가계부 기록을 삭제할까요? 되돌릴 수 없어요.')) {
      resetData()
      alert('초기화했어요.')
    }
  }

  return (
    <div className="animate-fade-up space-y-4">
      <header className="px-1 pt-2">
        <h1 className="text-[18px] font-bold text-ink">설정</h1>
      </header>

      {/* PC에서는 두 칸 — 왼쪽: 우리집 설정, 오른쪽: 데이터·계정 (2026-10-06) */}
      <PcColumns
        left={
          <>
            {/* 부부 연결 */}
            <Card>
              <h2 className="text-[13px] font-bold text-sub">부부 연결</h2>
              {/* 초대 화면은 '무엇을 해야 하는지'가 한눈에 — 제목 한 줄, 코드, 옆에 있으면 QR (2026-12-14) */}
              <p className="mt-1 text-[19px] font-extrabold text-ink">
                {spouseName}도 함께 쓸까요?
              </p>
              <p className="mt-1 text-[13px] leading-relaxed text-sub">
                {/* 예시에선 계정도 초대 코드도 없다 — 눌러도 아무 일 없던 버튼 대신 안내 (2026-11-19 점검) */}
                {!inviteCode
                  ? '가입하면 초대 코드가 생겨요. 배우자에게 보내면 같은 가계부를 함께 써요.'
                  : `같은 가계부를 같이 보고, 월말 정산도 둘이 함께 해요.${
                      memberNo
                        ? ` 내 계정은 구성원 ${memberNo}(${memberNo === 1 ? profile.member1Name : profile.member2Name})이에요.`
                        : ''
                    }`}
              </p>
              <div className="mt-3 rounded-btn bg-bg px-4 pb-4 pt-3 text-center">
                <p className="text-[12.5px] font-bold text-sub">초대 코드</p>
                <div className="mt-1 flex items-center justify-center gap-2">
                  <span className="tnum shrink-0 text-[24px] font-extrabold tracking-[0.25em] text-ink">
                    {inviteCode ?? '—'}
                  </span>
                  <button
                    onClick={copyInvite}
                    disabled={!inviteCode}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-btn text-sub active:bg-line disabled:opacity-40"
                    aria-label="초대 코드 복사"
                  >
                    {copied ? <Check size={18} /> : <Copy size={18} />}
                  </button>
                </div>
                {inviteCode && (
                  <p className="mt-1 text-[12.5px] leading-relaxed text-sub">
                    받는 분이 앱에서 이 코드를 넣으면 바로 연결돼요
                  </p>
                )}
              </div>
              <button
                onClick={sendInvite}
                disabled={!inviteCode}
                className="mt-2 flex h-12 disabled:opacity-40 w-full items-center justify-center gap-1.5 rounded-btn bg-brand text-[15px] font-bold text-white shadow-cta active:bg-brand-dark"
              >
                <Share2 size={17} />
                {invited ? '보냈어요' : '카톡·문자로 초대 보내기'}
              </button>
              {inviteCode && (
                <div className="mt-4 flex flex-col items-center border-t border-line pt-4">
                  <p className="text-[14px] font-bold text-ink">
                    옆에 있다면 휴대폰 카메라로 찍게 해 주세요
                  </p>
                  <p className="mb-3 mt-0.5 text-[12.5px] text-sub">
                    코드 없이 바로 참여 화면이 열려요
                  </p>
                  <InviteQr code={inviteCode} />
                </div>
              )}
            </Card>

            <SwitchHousehold />

            {/* 프로필 */}
            <Card>
              <h2 className="mb-3 text-[15px] font-bold text-ink">부부 정보</h2>
              <div className="space-y-3">
                <Field label="구성원 1" hint="예: 남편">
                  <NameInput
                    value={profile.member1Name}
                    onCommit={(v) => updateProfile({ member1Name: v })}
                    placeholder="남편"
                  />
                  <ColorSwatches
                    current={memberColor(1, profile)}
                    onPick={(c) => updateProfile({ member1Color: c })}
                  />
                </Field>
                <Field label="구성원 2" hint="예: 아내">
                  <NameInput
                    value={profile.member2Name}
                    onCommit={(v) => updateProfile({ member2Name: v })}
                    placeholder="아내"
                  />
                  <ColorSwatches
                    current={memberColor(2, profile)}
                    onPick={(c) => updateProfile({ member2Color: c })}
                  />
                </Field>
                {/* (나) 표시가 배우자 이름에 붙은 집 — 두 가지 경우가 있어 고르게 한다 (2026-10-07 제보:
                    "이름 바꾸기를 눌렀더니 내용은 안 바뀌고 이름만 바뀌어요") */}
                <button
                  onClick={() => setSwapOpen((v) => !v)}
                  aria-expanded={swapOpen}
                  className="w-full rounded-btn bg-bg py-2.5 text-[13px] font-bold text-sub active:bg-line"
                >
                  배우자 이름에 ⇄(나) 표시가 붙어 있어요
                </button>
                {swapOpen && (
                  <div className="space-y-2 rounded-btn border border-line p-3">
                    <p className="text-[12.5px] leading-relaxed text-sub">
                      지금 (나)는{' '}
                      <b className="text-ink">
                        {memberNo === 2 ? profile.member2Name : profile.member1Name}
                      </b>
                      에 붙어 있어요. 바꾸면{' '}
                      <b className="text-ink">
                        {memberNo === 2 ? profile.member1Name : profile.member2Name}
                      </b>
                      에 붙어요.
                    </p>
                    <button
                      disabled={swapping}
                      onClick={async () => {
                        setSwapping(true)
                        try {
                          await swapMembers()
                          setSwapOpen(false)
                        } catch {
                          alert('바꾸지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.')
                        } finally {
                          setSwapping(false)
                        }
                      }}
                      className="w-full rounded-btn bg-brand px-3 py-2.5 text-left text-white disabled:opacity-60"
                    >
                      <span className="block text-[13.5px] font-bold">
                        {swapping ? '바꾸는 중…' : '기록도 이름 따라 옮기기'}
                      </span>
                      <span className="block text-[11.5px] text-white">
                        {profile.member1Name} 이름으로 적은 예산·정산·소비 기록은 계속{' '}
                        {profile.member1Name} 것으로 남아요
                      </span>
                    </button>
                    <button
                      disabled={swapping}
                      onClick={() => {
                        updateProfile({
                          member1Name: profile.member2Name,
                          member2Name: profile.member1Name,
                          member1Color: profile.member2Color,
                          member2Color: profile.member1Color,
                        })
                        setSwapOpen(false)
                      }}
                      className="w-full rounded-btn bg-bg px-3 py-2.5 text-left active:bg-line"
                    >
                      <span className="block text-[13.5px] font-bold text-ink">
                        이름표만 바꾸기
                      </span>
                      <span className="block text-[11.5px] text-sub">
                        내가 적은 기록이 배우자 이름으로 보일 때 — 기록은 자리에 그대로
                      </span>
                    </button>
                  </div>
                )}
                {/* 한 달 시작일 — 급여일에 맞춰 15일부터 한 달로 쓰는 집 (2026-10-07 제보) */}
                <Field label="한 달 시작일" hint="월급날에 맞추면 편해요">
                  <MonthStartPicker
                    value={profile.monthStartDay ?? 1}
                    onChange={(d) => updateProfile({ monthStartDay: d })}
                  />
                </Field>
                <Field label="자녀" hint="생일을 넣으면 부모급여·아동수당 바뀌는 달을 맞춰요">
                  {childNames.length > 0 && (
                    <div className="mb-2 space-y-1.5">
                      {childNames.map((c) => (
                        <div key={c} className="flex items-center gap-2">
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-3 py-1.5 text-[13px] font-medium text-amber-600">
                            {c}
                            <button onClick={() => removeChild(c)} aria-label={`${c} 삭제`}>
                              <X size={13} className="text-amber-400" />
                            </button>
                          </span>
                          {/* 아이 생일 (2026-10-27) — 매달 들어오는 부모급여·아동수당 금액·끝나는 달 */}
                          <input
                            type="date"
                            value={profile.childBirths?.[c] ?? ''}
                            max={new Date().toLocaleDateString('sv-SE')}
                            onChange={(e) =>
                              updateProfile({
                                childBirths: {
                                  ...(profile.childBirths ?? {}),
                                  [c]: e.target.value,
                                },
                              })
                            }
                            aria-label={`${c} 생일`}
                            className="tnum min-w-0 flex-1 rounded-btn border border-line bg-white px-2 py-1.5 text-[13px] text-ink outline-none focus:border-brand"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newChild}
                      onChange={(e) => setNewChild(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && addChild()}
                      placeholder="자녀 이름 (예: 첫째, 자녀1)"
                      className="flex-1 rounded-btn border border-line bg-white px-3 py-2 text-[13px] text-ink outline-none focus:border-brand placeholder:text-cap"
                    />
                    <button
                      onClick={addChild}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-btn bg-brand text-white active:bg-brand-dark"
                      aria-label="자녀 추가"
                    >
                      <Plus size={18} />
                    </button>
                  </div>
                </Field>
              </div>
            </Card>

            {/* 카테고리 관리 */}
            <Card>
              <h2 className="mb-3 text-[15px] font-bold text-ink">카테고리 관리</h2>
              <div className="space-y-4">
                {GROUP_ORDER.map((g) => (
                  <div key={g}>
                    <p className="mb-1.5 text-[13px] font-semibold text-sub">{GROUP_LABEL[g]}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {categories[g].map((c) => (
                        <span
                          key={c}
                          className="inline-flex items-center gap-1 rounded-full bg-bg px-3 py-1.5 text-[13px] font-medium text-ink"
                        >
                          {c}
                          {/* 지우기 전에 묻는다 — 목록에서만 빠지고 적어 둔 기록은 남는다 (2026-11-19 점검) */}
                          <button
                            onClick={() => {
                              if (
                                window.confirm(
                                  `'${c}' 항목을 목록에서 뺄까요? 이미 적은 기록은 그대로 남아요.`,
                                )
                              )
                                removeCategory(g, c)
                            }}
                            aria-label={`${c} 삭제`}
                            className="-m-1.5 p-1.5"
                          >
                            <X size={13} className="text-cap" />
                          </button>
                        </span>
                      ))}
                    </div>
                    <div className="mt-2 flex gap-1.5">
                      <input
                        type="text"
                        value={newCat[g]}
                        onChange={(e) => setNewCat((s) => ({ ...s, [g]: e.target.value }))}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && newCat[g].trim()) submitCategory(g)
                        }}
                        placeholder="새 카테고리"
                        className="flex-1 rounded-btn border border-line bg-white px-3 py-2 text-[13px] text-ink outline-none focus:border-brand placeholder:text-cap"
                      />
                      <button
                        onClick={() => {
                          if (newCat[g].trim()) submitCategory(g)
                        }}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-btn bg-brand text-white active:bg-brand-dark"
                        aria-label="추가"
                      >
                        <Plus size={18} />
                      </button>
                    </div>
                    {catError?.group === g && (
                      <p className="mt-1.5 px-1 text-[12px] font-medium text-danger">
                        {catError.text}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </Card>

            {/* 홈 '이번 달 변동지출' 카드에 띄울 종류 (2026-12-21) */}
            <HomeCatsPicker />

            <ThemePicker />
          </>
        }
        right={
          <>
            {/* 데이터 관리 */}
            <Card>
              <h2 className="mb-3 text-[15px] font-bold text-ink">데이터 관리</h2>
              <div className="space-y-2">
                <button
                  onClick={handleExport}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-btn bg-bg text-[15px] font-semibold text-ink active:bg-line"
                >
                  <Download size={18} /> 기록 파일로 저장
                </button>
                {exportMsg && (
                  <p className="px-1 text-[12px] font-semibold text-brand" role="status">
                    {exportMsg}
                  </p>
                )}
                <button
                  onClick={() => fileRef.current?.click()}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-btn bg-bg text-[15px] font-semibold text-ink active:bg-line"
                >
                  <Upload size={18} /> 기록 파일 불러오기
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/json"
                  onChange={handleImport}
                  className="hidden"
                />
                <button
                  onClick={handleReset}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-btn bg-danger/10 text-[15px] font-semibold text-danger active:bg-danger/20"
                >
                  <RotateCcw size={18} /> {guest ? '이 기기 기록 지우기' : '데이터 초기화'}
                </button>
              </div>
            </Card>

            {/* 앱 받기 (2026-12-30) — 웹에서만. 홈 한 줄을 닫아도 여기엔 남는다 */}
            {!installHidden() && (
              <Card>
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-[15px] font-bold text-ink">모아불리 앱</h2>
                    <p className="mt-0.5 text-[13px] text-sub">홈 화면에서 바로 열려요</p>
                  </div>
                  <AppInstallButton />
                </div>
              </Card>
            )}

            {/* 알림 (2026-11-04) — 앱에서만 스위치, 웹은 안내 한 줄 */}
            <Card>
              <h2 className="mb-3 text-[15px] font-bold text-ink">알림</h2>
              <NotificationSettings />
            </Card>

            {/* 결제 알림 자동 기록 (2026-12-19) — 단축어가 보낸 결제를 기록 화면 확인함으로 */}
            <Card>
              <h2 className="mb-3 text-[15px] font-bold text-ink">결제 알림 자동 기록</h2>
              <AutoLogSettings />
            </Card>

            {/* 로그인 전엔 계정이 없다 — 비밀번호·탈퇴 대신 로그인만 (2026-12-22 초보자 검수) */}
            {guest && (
              <Card>
                <h2 className="text-[15px] font-bold text-ink">로그인</h2>
                <p className="mb-3 mt-1 text-[13px] leading-relaxed text-sub">
                  로그인하면 적어 둔 기록을 우리집 가계부로 옮기고, 배우자와 같이 볼 수 있어요.
                </p>
                <button
                  onClick={() => window.dispatchEvent(new Event(LOGIN_EVENT))}
                  className="h-12 w-full rounded-btn bg-brand text-[15px] font-bold text-white active:bg-brand-dark"
                >
                  로그인하기
                </button>
              </Card>
            )}

            {/* 계정 */}
            {!guest && (
              <Card>
                <h2 className="mb-3 text-[15px] font-bold text-ink">계정</h2>
                <div className="space-y-2">
                  {/* 마케팅 수신은 언제든 끌 수 있어야 한다 — 동의를 받았으면 철회 수단이 있어야 한다 */}
                  <MarketingToggle />
                  <PasswordForm />
                  <button
                    onClick={() => signOutEverywhere()}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-btn bg-bg text-[15px] font-semibold text-ink active:bg-line"
                  >
                    <LogOut size={18} /> 로그아웃
                  </button>
                  <button
                    onClick={withdraw}
                    disabled={deleting}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-btn bg-danger/10 text-[15px] font-semibold text-danger active:bg-danger/20 disabled:opacity-50"
                  >
                    <Trash2 size={18} /> {deleting ? '탈퇴 처리 중…' : '회원 탈퇴'}
                  </button>
                </div>
              </Card>
            )}

            {/* 의견 보내기 */}
            <FeedbackCard screen="settings" />

            {/* 운영자 전용 — 리포트 신청 관리 */}
            {isAdmin && (
              <Card onClick={() => navigate('/admin/reports')}>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="flex items-center gap-1.5 text-[15px] font-bold text-ink">
                      리포트 신청 🔒
                      {newRequests > 0 && (
                        <span className="tnum rounded-full bg-danger px-2 py-0.5 text-[11px] font-bold text-white">
                          새 신청 {newRequests}건
                        </span>
                      )}
                    </p>
                    <p className="mt-1 text-[13px] text-sub">
                      신청을 열면 초안이 자동으로 만들어져요
                    </p>
                  </div>
                  <ChevronRight size={18} className="shrink-0 text-cap" />
                </div>
              </Card>
            )}

            {/* 답변하는 사람(결영이네·남편) — staff 명단으로 확인 (2026-10-21) */}
            <StaffLinks />

            {/* 운영자 전용 — 처음 쓰는 사람이 어디서 그만두나 (2026-12-12) */}
            {isAdmin && (
              <Card onClick={() => navigate('/admin/funnel')}>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[15px] font-bold text-ink">처음 쓰는 사람 흐름 🔒</p>
                    <p className="mt-1 text-[13px] text-sub">
                      가입 → 첫 기록 → 예산 → 자산, 어디서 그만두는지 봐요
                    </p>
                  </div>
                  <ChevronRight size={18} className="shrink-0 text-cap" />
                </div>
              </Card>
            )}

            {/* 운영자 전용 — 받은 의견 분석 */}
            {isAdmin && (
              <Card onClick={() => navigate('/admin/feedback')}>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[15px] font-bold text-ink">받은 의견 분석 🔒</p>
                    <p className="mt-1 text-[13px] text-sub">사용자 의견을 AI로 정리해서 봐요</p>
                  </div>
                  <ChevronRight size={18} className="shrink-0 text-cap" />
                </div>
              </Card>
            )}

            {/* 약관·정책 */}
            <Card>
              <h2 className="mb-3 text-[15px] font-bold text-ink">약관·정책</h2>
              <div className="divide-y divide-line/70">
                {[
                  { label: '개인정보처리방침', to: '/legal/privacy' },
                  { label: '이용약관', to: '/legal/terms' },
                ].map((it) => (
                  <button
                    key={it.to}
                    onClick={() => navigate(it.to)}
                    className="flex w-full items-center justify-between py-3 text-left active:opacity-60"
                  >
                    <span className="text-[15px] text-ink">{it.label}</span>
                    <ChevronRight size={18} className="text-cap" />
                  </button>
                ))}
              </div>
            </Card>
          </>
        }
      />
      <SiteFooter />
      <p className="pb-2 text-center text-[12px] text-cap">모아불리 · v1.0</p>
    </div>
  )
}

// 팝업(prompt) 없이 화면 안에서 비밀번호를 설정하는 폼
/**
 * 마케팅 수신 켜고 끄기.
 * 가입할 때 안 했어도 여기서 켤 수 있고, 했어도 여기서 끌 수 있다.
 */
function MarketingToggle() {
  const [on, setOn] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setOn(marketingConsentOf(data.user)))
  }, [])

  const toggle = async () => {
    if (on === null || busy) return
    const next = !on
    setBusy(true)
    setMsg('')
    try {
      await setMarketingConsent(next)
      setOn(next)
      setMsg(next ? '이제 소식을 보내드려요' : '수신을 껐어요. 광고성 메일은 안 보내요')
    } catch {
      setMsg('바꾸지 못했어요. 잠시 후 다시 시도해 주세요')
    }
    setBusy(false)
  }

  if (on === null) return null

  return (
    <div className="rounded-btn bg-bg px-4 py-3">
      <label className="flex items-start gap-3">
        <input
          type="checkbox"
          checked={on}
          disabled={busy}
          onChange={toggle}
          className="mt-0.5 h-5 w-5 shrink-0 accent-brand"
        />
        <span className="min-w-0 flex-1">
          <span className="block text-[14.5px] font-semibold text-ink">
            새 기능·재테크 소식 받기 <span className="text-[12px] font-bold text-cap">(선택)</span>
          </span>
          <span className="mt-0.5 block text-[12.5px] leading-relaxed text-sub">
            끄면 광고성 메일은 보내지 않아요. 가입·정산 같은 안내 메일은 계속 갑니다
          </span>
        </span>
      </label>
      {msg && <p className="mt-2 pl-8 text-[12.5px] font-medium text-brand">{msg}</p>}
    </div>
  )
}

function PasswordForm() {
  // 비밀번호 재설정 메일 링크로 왔으면 바로 새 비밀번호 칸을 연다 (2026-11-19)
  const location = useLocation()
  const [open, setOpen] = useState(
    () => !!(location.state as { resetPassword?: boolean } | null)?.resetPassword,
  )
  const [pw, setPw] = useState('')
  // 한 번 더 (2026-11-23 제보: 정한 비밀번호로 이메일 로그인이 안 됨 — 오타를 못 보고 정했다)
  const [pw2, setPw2] = useState('')
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  // 로그인할 때 쓸 이메일 — 구글로 가입했으면 그 Gmail 주소
  const [email, setEmail] = useState('')
  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? ''))
  }, [])

  const save = async () => {
    if (busy) return
    if (pw.length < 6) {
      setMsg({ text: '비밀번호는 6자 이상이어야 해요.', ok: false })
      return
    }
    if (hasHangul(pw)) {
      setMsg({ text: '비밀번호에 한글이 섞였어요. 영문 자판으로 바꿔서 쳐 주세요.', ok: false })
      return
    }
    if (pw !== pw2) {
      setMsg({ text: '두 칸의 비밀번호가 달라요. 눈 버튼으로 확인해 보세요.', ok: false })
      return
    }
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password: pw })
    setBusy(false)
    if (error) {
      const text = error.message.includes('different from the old')
        ? '기존과 같은 비밀번호예요. 다른 걸로 정해주세요.'
        : `실패: ${error.message}`
      setMsg({ text, ok: false })
    } else {
      setMsg({
        text: email
          ? `비밀번호를 정했어요. 이제 ${email} + 이 비밀번호로도 로그인할 수 있어요.`
          : '비밀번호를 정했어요. 이제 이메일 + 이 비밀번호로도 로그인할 수 있어요.',
        ok: true,
      })
      setPw('')
      setPw2('')
      setOpen(false)
    }
  }

  return (
    <div className="space-y-2">
      {open ? (
        <div className="space-y-2 rounded-btn bg-bg p-3">
          {email && (
            <p className="px-1 text-[12.5px] text-sub">
              로그인 이메일 <b className="text-ink">{email}</b>
            </p>
          )}
          <PasswordInput
            value={pw}
            onChange={setPw}
            placeholder="새 비밀번호 (6자 이상)"
            label="새 비밀번호"
            autoComplete="new-password"
          />
          <PasswordInput
            value={pw2}
            onChange={setPw2}
            onEnter={save}
            placeholder="한 번 더"
            label="새 비밀번호 한 번 더"
            autoComplete="new-password"
          />
          <div className="flex gap-2">
            <button
              onClick={() => {
                setOpen(false)
                setPw('')
                setPw2('')
                setMsg(null)
              }}
              className="h-11 flex-1 rounded-btn bg-white text-[14px] font-semibold text-sub active:bg-line"
            >
              취소
            </button>
            <button
              onClick={save}
              disabled={busy || pw.length < 6 || !pw2}
              className="h-11 flex-1 rounded-btn bg-brand text-[14px] font-bold text-white active:bg-brand-dark disabled:opacity-40"
            >
              {busy ? '저장 중…' : '저장'}
            </button>
          </div>
        </div>
      ) : (
        <button
          onClick={() => {
            setOpen(true)
            setMsg(null)
          }}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-btn bg-bg text-[15px] font-semibold text-ink active:bg-line"
        >
          <KeyRound size={18} /> 비밀번호 설정·변경
        </button>
      )}
      {msg && <p className={`text-[13px] ${msg.ok ? 'text-brand' : 'text-danger'}`}>{msg.text}</p>}
    </div>
  )
}

function Field({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <label className="shrink-0 text-[13px] font-medium text-sub">{label}</label>
        {hint && <span className="text-[12px] text-cap">{hint}</span>}
      </div>
      {children}
    </div>
  )
}

/** 아바타 색상 선택 (6색 스와치) */
function ColorSwatches({
  current,
  onPick,
}: {
  current: MemberColor
  onPick: (c: MemberColor) => void
}) {
  return (
    <div className="mt-2 flex gap-2">
      {MEMBER_COLORS.map((c) => (
        <button
          key={c}
          onClick={() => onPick(c)}
          aria-label={`색상 ${c}`}
          className={`h-7 w-7 rounded-full ${COLOR_STYLE[c].dot} transition-transform active:scale-90 ${
            current === c ? 'ring-2 ring-ink ring-offset-2' : ''
          }`}
        />
      ))}
    </div>
  )
}

/**
 * 이름 칸 — 다 친 뒤 칸을 떠날 때(또는 Enter) 한 번만 저장한다 (2026-10-07).
 * 예전엔 한 글자마다 저장돼서, 이름으로 묶인 자산 주인과 어긋났다. 비우면 원래 이름으로 돌아간다.
 */
function NameInput({
  value,
  onCommit,
  placeholder,
}: {
  value: string
  onCommit: (v: string) => void
  placeholder: string
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    if (draft === null) return
    const v = draft.trim()
    if (v && v !== value) onCommit(v)
    setDraft(null)
  }
  return (
    <input
      type="text"
      value={draft ?? value}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
      }}
      placeholder={placeholder}
      className="w-full rounded-btn border border-line bg-white px-3.5 py-3 text-right text-[15px] font-semibold text-ink outline-none focus:border-brand placeholder:font-normal placeholder:text-cap"
    />
  )
}

/**
 * 배우자 가계부로 옮기기 (2026-10-18 제보: "남편이 초대 링크로 가입했는데 제 가계부로 안 넘어가요").
 * 초대 코드를 못 받고 '새로 만들기'를 눌러 각자 가계부가 생긴 집 — 혼자 쓰는 사람에게만 보인다.
 */
function SwitchHousehold() {
  const householdId = useLedgerStore((s) => s.householdId)
  const sample = useLedgerStore((s) => s.sample)
  const [alone, setAlone] = useState(false)
  const [open, setOpen] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!householdId || sample) return
    let live = true
    db.fetchMemberCount(householdId)
      .then((n) => live && setAlone(n < 2))
      .catch(() => {})
    return () => {
      live = false
    }
  }, [householdId, sample])

  if (!alone) return null
  const valid = /^[0-9A-F]{8}$/.test(code)

  const move = async () => {
    if (!valid || busy) return
    if (
      !confirm(
        '배우자 가계부로 옮길까요?\n지금 이 계정에 적은 기록(예산·정산·자산·소비 기록)은 지워지고, 배우자 가계부를 같이 쓰게 돼요.',
      )
    )
      return
    setBusy(true)
    setError('')
    try {
      await db.switchHousehold(code)
      window.location.reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : '옮기지 못했어요')
      setBusy(false)
    }
  }

  return (
    <Card>
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between text-left"
      >
        <span>
          <span className="block text-[15px] font-bold text-ink">배우자가 먼저 시작했나요?</span>
          <span className="mt-0.5 block text-[12.5px] text-sub">
            초대 코드로 배우자 가계부에 들어가요
          </span>
        </span>
        <ChevronRight
          size={18}
          className={`shrink-0 text-cap transition-transform ${open ? 'rotate-90' : ''}`}
        />
      </button>
      {open && (
        <div className="mt-3 space-y-2">
          <input
            value={code}
            onChange={(e) => {
              setCode(
                e.target.value
                  .toUpperCase()
                  .replace(/[^0-9A-F]/g, '')
                  .slice(0, 8),
              )
              setError('')
            }}
            placeholder="배우자 초대 코드 8자리"
            aria-label="배우자 초대 코드"
            className="tnum w-full rounded-btn border border-line bg-white px-4 py-3 text-center text-[17px] font-bold tracking-[0.2em] text-ink outline-none focus:border-brand placeholder:text-[14px] placeholder:font-normal placeholder:tracking-normal placeholder:text-cap"
          />
          <p className="px-1 text-[12px] leading-relaxed text-cap">
            배우자 설정 › 부부 연결에 있는 코드예요. 옮기면 지금 이 계정에 적은 기록은 지워져요.
          </p>
          {error && <p className="px-1 text-[12.5px] text-danger">{error}</p>}
          <button
            onClick={move}
            disabled={!valid || busy}
            className="h-12 w-full rounded-btn bg-ink text-[15px] font-bold text-white disabled:opacity-40"
          >
            {busy ? '옮기는 중…' : '배우자 가계부로 옮기기'}
          </button>
        </div>
      )}
    </Card>
  )
}

/** 묻고 답하기·상담 신청 바로가기 — staff 명단에 있는 사람(결영이네·남편)에게만 보인다 */
function StaffLinks() {
  const navigate = useNavigate()
  const [staff, setStaff] = useState(false)
  useEffect(() => {
    void amIStaff().then(setStaff)
  }, [])
  if (!staff) return null
  return (
    <Card>
      <p className="mb-2 text-[15px] font-bold text-ink">결영이네 답변 🔒</p>
      <div className="divide-y divide-line/70">
        {[
          { label: '묻고 답하기 · 답 달기', to: '/qna' },
          { label: '받은 1:1 상담 신청', to: '/admin/consult' },
        ].map((l) => (
          <button
            key={l.to}
            onClick={() => navigate(l.to)}
            className="flex w-full items-center justify-between py-3 text-left text-[14px] font-medium text-ink"
          >
            {l.label}
            <ChevronRight size={17} className="text-cap" />
          </button>
        ))}
      </div>
    </Card>
  )
}
