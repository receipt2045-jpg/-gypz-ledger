import PcShell from '../components/PcShell'
import { MAX_SHOTS, mergeShots, readShots } from '../lib/captureShots'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Baby,
  Banknote,
  Bike,
  Bitcoin,
  BookOpen,
  Building2,
  Bus,
  Car,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Coffee,
  Coins,
  Delete,
  Dog,
  Gift,
  HeartPulse,
  Home,
  ImagePlus,
  Keyboard,
  Mic,
  MonitorPlay,
  PiggyBank,
  Plane,
  Receipt,
  Shield,
  ShoppingBasket,
  Smartphone,
  Sparkles,
  Target,
  TrendingUp,
  Trash2,
  Umbrella,
  Utensils,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react'
import WeeklyCostCard from '../components/WeeklyCostCard'
import MonthSpendCard from '../components/MonthSpendCard'
import MonthlySpends from '../components/MonthlySpends'
import RecoCard from '../components/RecoCard'
import MonthCalendar, { type DayMark } from '../components/MonthCalendar'
import { NOTE_MAX } from '../components/ConfessEditRow'
import ConfessTable from '../components/ConfessTable'
import RecipeLink, { isFoodSpend } from '../components/RecipeLink'
import type { FilterState } from '../components/ExcelFilter'
import { captureToDrafts, pickCaptureDate, readSpendCapture } from '../lib/spendCapture'
import { AutoLogNotice } from '../components/AutoLogRunner'
import { CaptureError } from '../lib/stockDb'
import { noSpendDays } from '../lib/noSpend'
import { pickConfessReco, type RecoCard as Reco } from '../lib/reco'
import { resolveLedger } from '../lib/carryover'
import { isAutoSpend } from '../lib/monthlySpends'
import { useLedgerStore } from '../lib/store'
import { pickReaction, streakOf, type Reaction } from '../lib/reactions'
import {
  currentYm,
  formatComma,
  formatWon,
  periodDays,
  periodLabel,
  shiftYm,
  ymOfDay,
} from '../lib/format'
import { useMonthConfessions } from '../lib/useMonthConfessions'
import { readGuestMe, saveGuestMe } from '../lib/guest'
import { clearDraft, isDay, isList, readDraft, saveDraft } from '../lib/formDraft'
import { useStepHistory, useStepScroll } from '../lib/useStepHistory'
import { ymOfIso } from '../lib/confessLedger'
import { parseConfessionText, type ParsedEntry } from '../lib/confessParser'
import { catOptionLabel, GROUP_LABEL, NO_SPEND, visibleCategories } from '../lib/constants'
import type { CategoryGroup, Confession } from '../types'
import { NativeSpeech, type SpeechRecognitionLike } from '../lib/nativeSpeech'
import { isNative } from '../lib/native'

// 카테고리 아이콘 매핑 (없으면 Coins)
const ICONS: Record<string, typeof Coins> = {
  식비: Utensils,
  외식: UtensilsCrossed,
  배달: Bike,
  카페: Coffee,
  교통: Bus,
  생활용품: ShoppingBasket,
  건강: HeartPulse,
  육아: Baby,
  꾸밈: Sparkles,
  자기계발: BookOpen,
  여행: Plane,
  자동차: Car,
  문화생활: Clapperboard,
  세금: Receipt,
  반려견: Dog,
  경조사: Gift,
  보험: Shield,
  통신: Smartphone,
  용돈: Wallet,
  주거: Home,
  구독: MonitorPlay,
  주택청약: Building2,
  예금: PiggyBank,
  적금: PiggyBank,
  연금: Umbrella,
  목적저금: Target,
  주식: TrendingUp,
  부동산: Building2,
  코인: Bitcoin,
  주수입: Banknote,
  부수입: Banknote,
  투자수익: TrendingUp,
}

const QUICK_CHIPS = [1_000, 5_000, 10_000, 50_000]

// ── 인앱 음성인식 지원 판별 ──────────────────────
/** 음성 인식 오류 → 안내 한 줄. 말이 없었거나 직접 멈춘 건 조용히 (빈 문자열) */
function micErrorText(error?: string): string {
  if (error === 'no-speech' || error === 'aborted') return ''
  if (error === 'not-allowed' || error === 'service-not-allowed' || error === 'audio-capture')
    return '마이크가 막혀 있어요. 폰 설정(웹은 주소창 왼쪽 자물쇠)에서 마이크를 허용한 뒤 다시 눌러 주세요'
  if (error === 'network') return '인터넷이 끊겨 음성을 못 알아들었어요. 연결을 확인해 주세요'
  return '음성을 알아듣지 못했어요. 다시 누르거나 글자로 적어 주세요'
}

// iOS 홈화면 PWA에선 Web Speech API가 동작하지 않으므로 마이크 버튼을 숨긴다.
// (그 경우에도 키보드의 딕테이션 키로 같은 경험 가능)
function speechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (isNative()) return NativeSpeech
  const w = window as unknown as Record<string, unknown>
  const ctor = (w.SpeechRecognition ?? w.webkitSpeechRecognition) as
    (new () => SpeechRecognitionLike) | undefined
  if (!ctor) return null
  const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent)
  const standalone =
    (navigator as unknown as { standalone?: boolean }).standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches
  if (isIos && standalone) return null
  return ctor
}

/** 확인 화면에서 다루는 항목 (파싱 결과 + 수정 추적) */
interface DraftEntry extends ParsedEntry {
  key: number
  origCategory: string
  /** 줄글에서 뽑힌 말 — 메모를 고쳐도 별칭 학습은 이걸로 한다 */
  origNote?: string
  /** 캡처로 읽은 건 — 그 건의 날짜 (없으면 고른 날짜) */
  date?: string
  /** 캡처가 흐려서 다시 봐야 하는 건 */
  unsure?: boolean
  /** 캡처 날짜를 그대로 못 써서 고쳐 넣은 이유 */
  dateNote?: string
}

/** 적다 만 내용 (lib/formDraft) — 뒤로 가거나 새로고침해도 이어서 적게 */
interface SavedDraft {
  logDate: string
  spender: 1 | 2 | 'shared'
  cardOwner: 1 | 2 | 'cash'
  cardPicked: boolean
  mode: 'text' | 'picker'
  draft: string
  drafts: DraftEntry[] | null
  skipped: string[]
  leftNotes: string[]
  dupSkipped: string[]
  sel: { kind: CategoryGroup; category: string } | null
  amount: number
  note: string
}
const DRAFT = 'confess'
const isText = (v: unknown) => typeof v === 'string'
const isTexts = (v: unknown) => Array.isArray(v) && v.every(isText)
const savedDraftOk = (v: Record<string, unknown>) =>
  isDay(v.logDate) &&
  [1, 2, 'shared'].includes(v.spender as 1) &&
  [1, 2, 'cash'].includes(v.cardOwner as 1) &&
  ['text', 'picker'].includes(v.mode as string) &&
  isText(v.draft) &&
  (v.drafts === null ||
    (isList(v.drafts) &&
      v.drafts.every(
        (d) =>
          typeof d.key === 'number' &&
          typeof d.amount === 'number' &&
          isText(d.category) &&
          isText(d.origCategory) &&
          isText(d.kind) &&
          (d.date === undefined || isDay(d.date)),
      ))) &&
  [v.skipped, v.leftNotes, v.dupSkipped].every(isTexts) &&
  (v.sel === null || isText((v.sel as { category?: unknown } | undefined)?.category)) &&
  typeof v.amount === 'number' &&
  isText(v.note)

/** 지운 항목을 되돌릴 수 있는 시간 */
const UNDO_MS = 6_000

/**
 * 일일 고백 — 줄글/음성 입력이 기본.
 * "점심 9천원, 커피 5,500원" → 파싱 → 확인 → 저장 → 모아/불리 반응.
 * 버튼식(카테고리 그리드 → 숫자패드)은 보조 수단으로 유지.
 */
export default function Confess() {
  // 배우자·다른 기기에서 추가한 카테고리까지 고를 때 보이게 — 들어올 때 서버 최신으로 (2026-10-07)
  const refreshCategories = useLedgerStore((st) => st.refreshCategories)
  useEffect(() => {
    void refreshCategories()
  }, [refreshCategories])
  const navigate = useNavigate()
  const {
    categories: allCategories,
    memberNo,
    confessions,
    aliases,
    profile,
    addConfession,
    removeConfession,
    updateConfession,
    learnAliases,
    householdId,
    loadOlderConfessions,
  } = useLedgerStore()
  // 아이 없는 집엔 아동수당·용돈 수입 항목을 숨긴다
  const categories = useMemo(
    () => visibleCategories(allCategories, profile.childNames),
    [allCategories, profile.childNames],
  )

  // 적다 만 게 있으면 거기서부터 (2027-01-02)
  const [kept] = useState(() => readDraft<SavedDraft>(DRAFT, savedDraftOk))

  // 모드: 줄글(text, 기본) / 버튼(picker)
  const [mode, setMode] = useState<'text' | 'picker'>(kept?.mode ?? 'text')

  // 줄글 흐름
  const [draft, setDraft] = useState(kept?.draft ?? '')
  const [parseMsg, setParseMsg] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<DraftEntry[] | null>(
    kept?.drafts?.length ? kept.drafts : null,
  )
  const [skipped, setSkipped] = useState<string[]>(kept?.skipped ?? [])
  // 캡처로 적기 (2026-11-24) — 카드·은행 앱 캡처를 읽어 확인 화면으로
  const [capturing, setCapturing] = useState(false)
  const [dupSkipped, setDupSkipped] = useState<string[]>(kept?.dupSkipped ?? [])
  /** 확인 화면 아래에 알릴 것 — 환불이라 뺀 것, 금액이 너무 큰 것 */
  const [leftNotes, setLeftNotes] = useState<string[]>(kept?.leftNotes ?? [])
  /** 방금 휴지통으로 뺀 항목 — 잠깐 '되돌리기'를 띄운다 */
  const [removed, setRemoved] = useState<{ entry: DraftEntry; at: number } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  /** 방금 저장한 확인 목록 — 같은 목록을 두 번 저장하지 않게 */
  const savedRef = useRef<DraftEntry[] | null>(null)
  const [listening, setListening] = useState(false)
  // 마이크가 막혔거나 음성 인식이 안 될 때 안내 — 예전엔 버튼이 조용히 꺼지기만 했다 (사용성 점검 3순위, 2026-12-08)
  const [micError, setMicError] = useState('')
  const recRef = useRef<SpeechRecognitionLike | null>(null)
  const SR = useMemo(speechRecognitionCtor, [])

  // 버튼 흐름 (기존)
  const [sel, setSel] = useState<{
    kind: CategoryGroup
    category: string
  } | null>(kept?.sel ?? null)
  const [amount, setAmount] = useState(kept?.amount ?? 0)
  const [note, setNote] = useState(kept?.note ?? '')

  // 반응 화면 (공통)
  const [result, setResult] = useState<{
    reaction: Reaction
    streak: number
    saved: { category: string; kind: CategoryGroup; amount: number; note?: string }[]
    /** 적은 날짜의 달 — 지난달을 채웠으면 그 달 합계를 보여 준다 */
    ym: string
    /** 맞춤 추천 카드 — 저장하는 순간 한 번만 고른다(보이면 '오늘 봄'이 돼서 다시 고르면 바뀐다) */
    reco: Reco | null
    /** 저장하던 단계 — 결과 화면에서 뒤로 밀면 빈 입력으로 */
    depth: number
  } | null>(null)

  useEffect(() => () => recRef.current?.stop(), [])

  // 자주 쓰는 순 정렬 (최근 고백 횟수 기준)
  const freq = useMemo(() => {
    const m = new Map<string, number>()
    for (const c of confessions) m.set(c.category, (m.get(c.category) ?? 0) + 1)
    return m
  }, [confessions])

  const sortByFreq = (list: string[]) =>
    [...list].sort((a, b) => (freq.get(b) ?? 0) - (freq.get(a) ?? 0))

  // 어느 날짜로 적을지 — 며칠 밀렸을 때 지난 날짜로도 적을 수 있게
  const today = new Date().toLocaleDateString('sv-SE')
  const [logDate, setLogDateState] = useState(kept && kept.logDate <= today ? kept.logDate : today)
  // 날짜 칸에 연도를 치는 중엔 '0002-12-20' 같은 값이 온다 — 그때는 이번 달로 둔다
  const logYm = logDate >= '2015-01-01' && logDate <= today ? ymOfDay(logDate) : currentYm()
  // 지난달을 채우는 중이면 그 달 기록을 다 읽어 온다 — 합계·목록이 모자라지 않게 (2027-01-01)
  useMonthConfessions(logYm)

  const memberNames: [string, string] = [profile.member1Name, profile.member2Name]

  // 누구 지출인지 — 한 사람이 부부 것을 몰아서 적는 집이 많아서 골라 적을 수 있게 했다
  // '공동'은 한 사람 것으로 가를 수 없는 지출(공동 생활비 등). 저장할 땐 적은 사람 번호 + shared 표시
  const [spender, setSpender] = useState<1 | 2 | 'shared'>(kept?.spender ?? memberNo ?? 1)
  const me: 1 | 2 = memberNo ?? 1
  // 로그인 없이 쓰면 내가 누구인지 모른다 — 한 번 묻는다 (2026-12-22 초보자 검수: 아내가 써도 다 남편 기록이 됐다)
  const guest = useLedgerStore((s) => s.guest)
  const [askMe, setAskMe] = useState(() => guest && readGuestMe() === null)
  const chooseMe = (no: 1 | 2) => {
    saveGuestMe(no)
    useLedgerStore.setState({ memberNo: no })
    setSpender(no)
    setCardOwner(no)
    setAskMe(false)
  }
  /** 기록에 남길 사람 번호 — 공동이면 적은 사람 */
  const spenderNo: 1 | 2 = spender === 'shared' ? me : spender
  const spenderLabel = spender === 'shared' ? '공동' : memberNames[spender - 1]
  // 누구 카드로 썼는지 — 연말정산 카드 공제가 명의자 기준이라 쌓아두면 추천이 정확해진다
  // 'cash' = 현금으로 냄 (2026-10-21 의견)
  const [cardOwner, setCardOwner] = useState<1 | 2 | 'cash'>(kept?.cardOwner ?? memberNo ?? 1)
  // 카드를 직접 고르기 전까지는 '쓴 사람 = 그 사람 카드'로 따라간다 (대부분 그렇다)
  const [cardPicked, setCardPicked] = useState(kept?.cardPicked ?? false)
  const pickSpender = (m: 1 | 2 | 'shared') => {
    setSpender(m)
    // 공동은 누구 카드인지 짐작할 수 없다 — 카드 선택은 그대로 둔다
    if (!cardPicked && m !== 'shared') setCardOwner(m)
  }
  const pickCardOwner = (m: 1 | 2 | 'cash') => {
    setCardOwner(m)
    setCardPicked(true)
  }

  // 우리집 기록 (최근 14일 + 지금 고른 날짜) — 배우자 몫도 대신 적으니 둘 다 보여야 고칠 수 있다.
  //
  // 제보(9/15·9/16, 3건): "9월 1일 소비를 아무리 입력해도 저장이 안 돼요", "버튼으로 오늘 기록 안 돼요".
  // 저장은 됐는데 안 보였다. 9월 15일 오후엔 9월 1일 낮 12시 기록이 '최근 14일' 밖이라
  // 목록에서 빠졌다. 고른 날짜의 기록은 기간과 상관없이 항상 보여준다.
  //
  // 2026-11-17 의견: "과거 기록을 일주일 단위로만 볼 수 있어 불편해요", "이전에 입력해둔 소비기록이 사라져요".
  // 처음엔 14일만, '지난 기록 더 보기'로 30일씩 더 — 앱에 없는 앞선 기록은 서버에서 더 읽어 온다.
  const [days, setDays] = useState(14)
  // 서버에서 30일씩 두 번 연달아 읽은 게 없으면 더 앞선 기록은 없다고 보고 버튼을 거둔다 (2026-11-19 점검:
  // 로그인한 집은 더 볼 게 없어도 버튼이 끝없이 떴다)
  const [emptyLoads, setEmptyLoads] = useState(0)
  const showMore = () => {
    const next = days + 30
    setDays(next)
    const until = new Date()
    until.setHours(0, 0, 0, 0)
    until.setDate(until.getDate() - next)
    void loadOlderConfessions(until).then((n) => {
      if (n !== null) setEmptyLoads((e) => (n === 0 ? e + 1 : 0))
    })
  }
  const recent = useMemo(() => {
    const since = new Date()
    since.setHours(0, 0, 0, 0)
    since.setDate(since.getDate() - days)
    return confessions
      .filter(
        (c) =>
          new Date(c.createdAt) >= since ||
          new Date(c.createdAt).toLocaleDateString('sv-SE') === logDate ||
          // 지난달을 채우는 중이면 그 달은 1일부터 (2027-01-01: 12/18부터만 보였다)
          (logYm !== currentYm() && ymOfIso(c.createdAt) === logYm),
      )
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
  }, [confessions, logDate, logYm, days])
  // 더 볼 게 있는지 — 앱에 더 앞선 기록이 있거나, 서버에서 더 읽을 수 있으면
  const sinceLabel = (() => {
    const d = new Date()
    d.setDate(d.getDate() - days)
    // 지난달을 채우는 중이면 그 달 첫날부터 보인다
    const first = new Date(`${periodDays(logYm)[0]}T00:00:00`)
    if (logYm === shiftYm(currentYm(), -1) && first < d)
      return `${first.getMonth() + 1}월 ${first.getDate()}일`
    return `${d.getMonth() + 1}월 ${d.getDate()}일`
  })()
  const hasOlder =
    (!!householdId && emptyLoads < 2) ||
    confessions.some((c) => new Date(c.createdAt).getTime() < Date.now() - days * 86_400_000)

  // 고치는 중인 기록 — 한 번에 하나만
  // 우리집 기록 표 거르기 — 엑셀처럼 칸 이름 옆 ▾ (2026-11-25)
  const [recF, setRecF] = useState<FilterState>({})
  const [calF, setCalF] = useState<FilterState>({}) // 달력에서 고른 날 표의 거르기

  /** '9월 1일' — 지난 날짜로 적는 중임을 알릴 때 */
  const logDateLabel = `${Number(logDate.slice(5, 7))}월 ${Number(logDate.slice(8, 10))}일`

  /**
   * 지난 날짜로 적는 중이면 띠를 띄운다.
   * 예전엔 줄글 화면에서 날짜를 바꾸면 '버튼으로 고르기'·숫자 입력 화면에선 날짜가 안 보여서,
   * 오늘 것을 적는다고 생각하고 적은 게 전부 그 지난 날짜로 들어갔다.
   */
  const pastDateBanner =
    logDate === today ? null : (
      <div className="mx-5 mb-2 flex items-center justify-between gap-2 rounded-btn bg-amber-50 px-3.5 py-2.5">
        <span className="text-[13px] font-bold text-amber-700">
          📅 {logDateLabel} 기록으로 적는 중
        </span>
        <button
          onClick={() => setLogDate(today)}
          className="tap shrink-0 rounded-full bg-white px-2.5 py-1 text-[12px] font-bold text-amber-700 active:bg-amber-100"
        >
          오늘로
        </button>
      </div>
    )

  // 날짜별로 묶어서 보여준다
  const recentByDate = useMemo(() => {
    const m = new Map<string, typeof recent>()
    for (const c of recent) {
      const d = new Date(c.createdAt).toLocaleDateString('sv-SE')
      m.set(d, [...(m.get(d) ?? []), c])
    }
    return [...m.entries()]
  }, [recent])

  // 고른 사람이 그 날 이미 기록했는지 (무지출 버튼 노출 여부)
  // '공동'을 고른 상태에선 무지출 버튼을 안 띄운다 — "공동은 오늘 안 썼어요"는 말이 안 된다
  const confessedToday =
    spender === 'shared' ||
    recent.some(
      (c) =>
        c.memberNo === spender &&
        new Date(c.createdAt).toLocaleDateString('sv-SE') === logDate &&
        // 저절로 적힌 통신비·할부는 오늘 쓴 게 아니다
        !isAutoSpend(c, profile.monthlySpends ?? []),
    )

  const groups: { title: string; kind: CategoryGroup; cats: string[] }[] = [
    {
      title: '변동지출',
      kind: 'variable',
      cats: sortByFreq(categories.variable),
    },
    { title: '고정지출', kind: 'fixed', cats: sortByFreq(categories.fixed) },
    { title: '저축', kind: 'saving', cats: categories.saving },
    { title: '투자', kind: 'investment', cats: categories.investment },
    // 제보(9/11): "들어온 돈도 바로바로 적고 싶어요. 정산할 때까지 기다리면 까먹어요".
    // 적어두면 정산 수입 단계에 '이번 달 기록 합계'로 떠서 눌러 반영할 수 있다.
    { title: '수입 · 들어온 돈', kind: 'income', cats: categories.income },
  ]

  // ── 달력으로 보기 (2026-11-24 결영 요청: "지출 내역 달력으로도 볼 수 있으면") ──
  const [confView, setConfViewState] = useState<'list' | 'calendar'>(() => {
    try {
      return localStorage.getItem('moabuli.confess.view') === 'calendar' ? 'calendar' : 'list'
    } catch {
      return 'list'
    }
  })
  const setConfView = (v: 'list' | 'calendar') => {
    setConfViewState(v)
    try {
      localStorage.setItem('moabuli.confess.view', v)
    } catch {
      /* 기억 못 해도 그대로 */
    }
  }
  // 달력도 위 '쓴 돈' 카드처럼 우리집 한 달(시작일~)로 — 한 화면에 이번 달 합계가 둘이었다 (2027-01-02)
  const [calYm, setCalYm] = useState(() => ymOfDay(logDate))
  const [calDay, setCalDay] = useState<string | null>(logDate)
  const calDays = useMemo(() => periodDays(calYm), [calYm])
  // 적을 날짜를 바꾸면 달력도 그날로
  const setLogDate = (day: string) => {
    setLogDateState(day)
    if (day < '2015-01-01' || day > today) return
    setCalYm(ymOfDay(day))
    setCalDay(day)
  }
  // 지난달로 넘기면 앱에 없는 그 달 기록을 서버에서 읽어 온다
  useEffect(() => {
    if (confView !== 'calendar') return
    void loadOlderConfessions(new Date(`${calDays[0]}T00:00:00`))
  }, [confView, calDays, loadOlderConfessions])
  const dayOf = (c: Confession) => new Date(c.createdAt).toLocaleDateString('sv-SE')
  const calMonth = useMemo(
    () => confessions.filter((c) => ymOfIso(c.createdAt) === calYm),
    [confessions, calYm],
  )
  // 나간 돈 = 변동·고정 지출, 들어온 돈 = 수입. 저축·투자는 칸에 안 센다
  const calMarks = useMemo(() => {
    const m: Record<string, DayMark> = {}
    for (const c of calMonth) {
      if (c.kind !== 'income' && c.kind !== 'variable' && c.kind !== 'fixed') continue
      const d = (m[dayOf(c)] ??= {})
      if (c.kind === 'income') d.plus = (d.plus ?? 0) + c.amount
      else d.minus = (d.minus ?? 0) + c.amount
    }
    for (const day of noSpendDays(calYm, calMonth, confessions, today, calDays))
      (m[day] ??= {}).heart = true
    return m
  }, [calMonth, calYm, calDays, confessions, today])
  const calOut = Object.values(calMarks).reduce((t, d) => t + (d.minus ?? 0), 0)
  const calIn = Object.values(calMarks).reduce((t, d) => t + (d.plus ?? 0), 0)
  const calDayIn = calDay && calDays.includes(calDay) ? calDay : null
  const calDayList = calDayIn
    ? calMonth
        .filter((c) => dayOf(c) === calDayIn)
        .sort((x, y) => (x.createdAt < y.createdAt ? 1 : -1))
    : []

  // ── 단계 — 뒤로 밀면 한 단계만 (2027-01-02) ──
  const depth = result ? result.depth : drafts ? 1 : mode === 'picker' ? (sel ? 2 : 1) : 0
  useStepHistory(depth, (to) => {
    if (result) reset()
    else if (drafts) setDrafts(null)
    else {
      setSel(null)
      if (to === 0) setMode('text')
    }
  })
  useStepScroll(result ? 'result' : drafts ? 'confirm' : `${mode}${depth}`)

  // 적는 동안 이 탭에 잠깐 둔다. 저장했거나 아직 적은 게 없으면 지운다
  useEffect(() => {
    if (result || !(draft.trim() || drafts || sel)) return clearDraft(DRAFT)
    const now: SavedDraft = {
      logDate,
      spender,
      cardOwner,
      cardPicked,
      mode,
      draft,
      drafts,
      skipped,
      leftNotes,
      dupSkipped,
      sel,
      amount,
      note,
    }
    saveDraft(DRAFT, now)
  }, [
    result,
    logDate,
    spender,
    cardOwner,
    cardPicked,
    mode,
    draft,
    drafts,
    skipped,
    leftNotes,
    dupSkipped,
    sel,
    amount,
    note,
  ])

  // '되돌리기'는 잠깐만
  useEffect(() => {
    if (!removed) return
    const t = window.setTimeout(() => setRemoved(null), UNDO_MS)
    return () => window.clearTimeout(t)
  }, [removed])
  useEffect(() => {
    if (!drafts) setRemoved(null)
  }, [drafts])
  const undoRemove = () => {
    if (!removed) return
    setDrafts((prev) => prev && [...prev.slice(0, removed.at), removed.entry, ...prev.slice(removed.at)])
    setRemoved(null)
  }

  // ── 저장 (양쪽 흐름 공통) ───────────────────
  const finishSave = (
    entries: {
      category: string
      kind: CategoryGroup
      amount: number
      note?: string
      date?: string
      cash?: boolean
    }[],
  ) => {
    // 지난 날짜를 골랐으면 그 날 낮 12시로 — 시간대가 밀려 하루 어긋나는 걸 막는다
    // 캡처로 읽은 건은 그 건의 날짜로
    const createdAtOf = (day: string) =>
      day === today ? new Date().toISOString() : new Date(`${day}T12:00:00`).toISOString()
    let last = null as ReturnType<typeof addConfession> | null
    for (const e of entries) {
      const createdAt = createdAtOf(e.date ?? logDate)
      // 그 건만 '현금'이라고 적었으면 그 건만 현금으로 (2026-12-22)
      const pay = e.cash ? 'cash' : cardOwner
      last = addConfession({
        category: e.category,
        kind: e.kind,
        amount: e.amount,
        note: e.note,
        createdAt,
        // 고른 사람 지출로 적는다 — 배우자 몫을 대신 적을 수 있다. 공동이면 적은 사람 + 표시
        memberNo: spenderNo,
        shared: spender === 'shared' ? true : undefined,
        // 카드값이 아닌 것(저축·투자·수입)에는 카드 주인을 남기지 않는다
        cardOwner:
          (e.kind === 'variable' || e.kind === 'fixed') && pay !== 'cash' ? pay : undefined,
        cash: (e.kind === 'variable' || e.kind === 'fixed') && pay === 'cash' ? true : undefined,
      })
    }
    if (!last) return
    const all = useLedgerStore.getState().confessions
    // 여러 건이면 지출(변동·고정) 중 최고액을 저격 대상으로
    const spend = entries.filter((e) => e.kind === 'variable' || e.kind === 'fixed')
    const headline = (spend.length ? spend : entries).reduce((a, b) =>
      b.amount > a.amount ? b : a,
    )
    const savedYm = ymOfDay(headline.date ?? logDate)
    const reaction = pickReaction(
      {
        category: headline.category,
        kind: headline.kind,
        amount: headline.amount,
      },
      all,
      savedYm,
    )
    // 연속 일수는 '쓴 사람' 기준 — 남편 몫을 적었으면 남편 연속이 이어진다
    const streak = streakOf(all, spenderNo)
    const ym = currentYm()
    const reco = pickConfessReco(
      spend.map((e) => e.category),
      all,
      resolveLedger(useLedgerStore.getState().ledgers, ym).items,
      ym,
    )
    setResult({
      reaction,
      streak,
      ym: savedYm,
      saved: entries.map(({ category, kind, amount, note }) => ({
        category,
        kind,
        amount,
        note,
      })),
      reco,
      depth,
    })
  }

  // ── 무지출: 0원으로 바로 저장 (확인 단계 없음) ─
  const saveNoSpend = () => {
    finishSave([{ category: NO_SPEND, kind: 'variable', amount: 0 }])
  }

  // ── 줄글: 파싱 → 확인 단계로 ────────────────
  const runParse = () => {
    const r = parseConfessionText(draft, categories, aliases)
    // 환불·취소는 쓴 돈이 아니라 뺀다 — 예전엔 그대로 지출로 적혔다 (2026-12-22 초보자 검수)
    const entries = r.entries.filter((e) => !e.refund)
    const refunds = r.entries.filter((e) => e.refund).map((e) => e.raw)
    if (entries.length === 0) {
      setParseMsg(
        refunds.length
          ? '환불·취소는 새로 적지 말고, 아래 우리집 기록에서 원래 기록을 지우거나 금액을 고쳐 주세요.'
          : r.tooBig.length
            ? '한 번에 9억 9,999만원까지 적을 수 있어요. 금액을 다시 봐 주세요.'
            : '금액을 찾지 못했어요. "커피 5천원, 점심 9,000원"처럼 적어 주세요.',
      )
      return
    }
    setParseMsg(null)
    setSkipped(r.skipped)
    setLeftNotes([
      ...refunds.map((t) => `환불·취소라 뺐어요: ${t}. 원래 기록을 고쳐 주세요`),
      ...r.tooBig.map((t) => `금액이 너무 커서 뺐어요: ${t}`),
    ])
    const dayBack = (n: number) => {
      const d = new Date()
      d.setDate(d.getDate() - n)
      return d.toLocaleDateString('sv-SE')
    }
    setDrafts(
      entries.map((e, i) => ({
        ...e,
        // 날짜·결제를 확인 화면에서 보고 고칠 수 있게
        date: e.daysAgo ? dayBack(e.daysAgo) : logDate,
        key: i,
        origCategory: e.category,
        origNote: e.note,
      })),
    )
  }

  // ── 캡처: 읽기 → 확인 단계로 (2026-11-24) ──────
  const runCapture = async (files: File[]) => {
    setCapturing(true)
    setParseMsg(null)
    try {
      const { results, notes } = await readShots(files, (f) =>
        readSpendCapture(f, categories, today),
      )
      const { items, overlap } = mergeShots(results, (it) =>
        [it.date, it.amount, it.kind === 'income', String(it.merchant ?? '').replace(/\s/g, '')].join('|'),
      )
      if (overlap.length)
        notes.push(
          `사진끼리 겹쳐서 한 번만 적은 것: ${overlap.map((it) => `${it.merchant} ${Number(it.amount).toLocaleString('ko-KR')}원`).join(' / ')}`,
        )
      // 앱에 아직 안 읽어 온 옛 기록과도 겹치는지 보려고, 캡처에서 가장 이른 날 일주일 전까지 먼저 읽어 온다
      const earliest = items
        .map((it) => pickCaptureDate(String(it.date ?? ''), logDate, today).date)
        .sort()[0]
      if (earliest) {
        const from = new Date(`${earliest}T00:00:00`)
        from.setDate(from.getDate() - 7)
        await loadOlderConfessions(from)
      }
      const r = captureToDrafts(
        items,
        categories,
        aliases,
        useLedgerStore.getState().confessions,
        logDate,
        today,
      )
      if (r.drafts.length === 0) {
        setParseMsg(
          [
            r.dup.length
              ? '캡처에 있는 건 이미 다 적혀 있어요'
              : '캡처에서 결제·입금 내역을 못 찾았어요. 금액이 보이게 다시 캡처해 주세요',
            ...notes,
          ].join('. '),
        )
        return
      }
      setSkipped([])
      setLeftNotes(notes)
      setDupSkipped(r.dup)
      setDrafts(
        r.drafts.map((e, i) => ({
          ...e,
          key: i,
          origCategory: e.category,
          origNote: e.note,
        })),
      )
    } catch (err) {
      const reason = err instanceof CaptureError ? err.reason : 'failed'
      setParseMsg(
        reason === 'login'
          ? '캡처로 적기는 로그인하면 쓸 수 있어요'
          : reason === 'limit'
            ? '오늘 캡처 읽기 횟수를 다 썼어요. 내일 다시 해 주세요'
            : '캡처를 읽지 못했어요. 잠시 뒤 다시 해 주세요',
      )
    } finally {
      setCapturing(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  // ── 줄글: 확인 → 저장 ───────────────────────
  const saveDrafts = () => {
    if (!drafts?.length) return
    // 저장 버튼을 두 번 눌러도 한 번만 적는다 (2026-11-30 제보: 캡처 기록이 두 번 들어감)
    // 시간(1.5초)으로 막았더니 이어서 적은 다음 건의 첫 번 누름까지 먹었다 (2027-01-01) — 같은 목록일 때만 막는다
    if (savedRef.current === drafts) return
    savedRef.current = drafts
    // 카테고리를 고쳤거나 매칭에 실패했던 항목은 별칭으로 학습 (다음부턴 자동)
    const patch: Record<string, string> = {}
    for (const d of drafts) {
      const word = d.origNote?.split(' ')[0]
      if (!word || word.length < 2) continue
      if (d.category !== d.origCategory || !d.matched) patch[word] = d.category
    }
    if (Object.keys(patch).length) learnAliases(patch)
    finishSave(drafts.map((d) => ({ ...d, note: d.note?.trim() || undefined })))
  }

  const toggleMic = () => {
    if (!SR) return
    if (listening) {
      recRef.current?.stop()
      return
    }
    const rec = new SR()
    recRef.current = rec
    rec.lang = 'ko-KR'
    rec.continuous = false
    rec.interimResults = false
    rec.onresult = (ev) => {
      const text = Array.from({ length: ev.results.length }, (_, i) => ev.results[i][0].transcript)
        .join(' ')
        .trim()
      if (text) setDraft((d) => (d.trim() ? `${d.trim()}, ${text}` : text))
    }
    rec.onend = () => setListening(false)
    rec.onerror = (ev) => {
      setListening(false)
      setMicError(micErrorText(ev?.error))
    }
    setMicError('')
    setListening(true)
    rec.start()
  }

  const reset = () => {
    setSel(null)
    setAmount(0)
    setNote('')
    setResult(null)
    setDraft('')
    setDrafts(null)
    setSkipped([])
    setLeftNotes([])
    setDupSkipped([])
    setParseMsg(null)
  }

  const tapDigit = (d: string) => {
    if (d === '⌫') {
      setAmount((a) => Math.floor(a / 10))
      return
    }
    setAmount((a) => {
      const next = a * 10 + (d === '00' ? 0 : Number(d))
      const withDouble = d === '00' ? a * 100 : next
      return Math.min(withDouble, 999_999_999)
    })
  }

  // ── 반응 화면 ─────────────────────────────
  if (result) {
    // 들어온 돈을 쓴 돈에 더하지 않는다 (2027-01-01)
    const totals = (
      [
        ['나간 돈', result.saved.filter((e) => e.kind !== 'income')],
        ['들어온 돈', result.saved.filter((e) => e.kind === 'income')],
      ] as const
    ).filter(([, list]) => list.length > 0)
    return (
      <Frame>
        <Top onBack={() => navigate('/')} title="오늘의 소비 기록" />
        <div className="flex flex-1 flex-col px-5 pt-2 animate-fade-up">
          {/* 지난 날짜로 적었으면 어디로 들어갔는지 분명히 말한다 */}
          {logDate !== today && (
            <p className="mb-2 text-[13px] font-bold text-amber-700">
              📅 {logDateLabel} 기록으로 저장했어요
            </p>
          )}
          {/* 방금 기록한 내용 */}
          <div className="mb-5 rounded-card bg-card px-5 py-4 shadow-card">
            {result.saved.map((e, i) => (
              <div key={i} className="flex items-center justify-between py-1">
                <span className="text-[14px] text-sub">
                  {e.category}
                  {e.note && <span className="text-cap"> · {e.note}</span>}
                </span>
                <span className="tnum text-[15px] font-bold text-ink">{formatWon(e.amount)}</span>
              </div>
            ))}
            {result.saved.length > 1 && (
              <div className="mt-2 border-t border-line pt-2">
                {totals.map(([name, list]) => (
                  <div key={name} className="flex items-center justify-between">
                    <span className="text-[13px] font-bold text-sub">{name}</span>
                    <span className="tnum text-[20px] font-extrabold text-ink">
                      {formatWon(list.reduce((s, e) => s + e.amount, 0))}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 방금 쓴 것까지 더해서 이번 달 얼마 남았는지 — 소비 조절은 기록한 순간에 */}
          <div className="mb-5">
            <MonthSpendCard initial={spender} ym={result.ym} />
          </div>

          {/* 캐릭터 말풍선 */}
          <div className="space-y-3">
            {result.reaction.bubbles.map((b, i) => (
              <div key={i} className={`flex ${b.who === '불리' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] ${b.who === '불리' ? 'text-right' : ''}`}>
                  <p
                    className={`mb-1 text-[12px] font-bold ${
                      b.who === '모아' ? 'text-brand' : 'text-amber-600'
                    }`}
                  >
                    {b.who === '모아' ? '🐷 모아' : '📈 불리'}
                  </p>
                  <div
                    className={`inline-block rounded-2xl px-4 py-3 text-left text-[14px] leading-relaxed shadow-card ${
                      b.who === '모아'
                        ? 'rounded-tl-sm bg-card text-ink'
                        : 'rounded-tr-sm bg-brand text-white'
                    }`}
                  >
                    {b.text}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* 불리 실행 액션 */}
          {result.reaction.action && (
            <button
              // '한도·예산 정해두기'는 예산 세우는 화면으로 — 가계부 탭으로만 가서 정할 곳을 못 찾았다 (사용성 점검 3순위, 2026-12-08)
              onClick={() =>
                navigate(/(한도|예산)/.test(result.reaction.action ?? '') ? '/budget' : '/monthly')
              }
              className="mt-4 flex w-full items-center justify-between gap-2 rounded-card bg-amber-50 px-4 py-3 text-left active:bg-amber-100"
            >
              <span className="text-[14px] font-bold text-amber-700">{result.reaction.action}</span>
              <ChevronRight size={18} className="shrink-0 text-amber-500" />
            </button>
          )}

          {/* 먹는 데 쓴 돈을 적었으면 집밥 플래너로 (2026-11-26 결영 요청) */}
          {result.saved.some((e) => isFoodSpend(e.category)) && (
            <div className="mt-4">
              <RecipeLink variant="nudge" />
            </div>
          )}

          {/* 맞춤 추천 한 장 (2026-10-24) — 방금 적은 것에 맞는 계산기·원팀. 같은 카드는 하루 한 번 */}
          {result.reco && (
            <div className="mt-4">
              <RecoCard card={result.reco} slot="confess" />
            </div>
          )}

          {/* 스트릭 — 지난 날짜로 적으면 0일이 나온다. "0일 연속"은 안 보여주는 게 낫다 */}
          {result.streak > 0 && (
            <p className="mt-6 text-center text-[14px] font-bold text-ink">
              🔥 {result.streak}일 연속 기록 중!
            </p>
          )}
        </div>
        <BottomBar>
          <div className="flex gap-2">
            <button
              onClick={reset}
              className="h-14 flex-1 rounded-btn bg-white text-[15px] font-bold text-ink shadow-cta active:bg-line"
            >
              한 건 더 기록
            </button>
            <button
              onClick={() => navigate('/')}
              className="h-14 flex-1 rounded-btn bg-brand text-[15px] font-bold text-white shadow-cta active:bg-brand-dark"
            >
              홈으로
            </button>
          </div>
        </BottomBar>
      </Frame>
    )
  }

  // ── 줄글: 확인 화면 ────────────────────────
  if (drafts) {
    const expense: { kind: CategoryGroup; label: string; cats: string[] }[] = [
      {
        kind: 'variable',
        label: GROUP_LABEL.variable,
        cats: categories.variable,
      },
      { kind: 'fixed', label: GROUP_LABEL.fixed, cats: categories.fixed },
      // 들어온 돈도 고칠 수 있게 (2026-10-27 아동수당·용돈)
      { kind: 'income', label: GROUP_LABEL.income, cats: categories.income },
    ]
    return (
      <Frame>
        <Top
          onBack={() => setDrafts(null)}
          title="이렇게 기록할까요?"
          subtitle="종류·금액·메모를 눌러 고칠 수 있어요"
        />
        {pastDateBanner}
        <div className="flex-1 space-y-3 px-5 pb-10 pt-1">
          {drafts.map((d) => {
            const Icon = ICONS[d.category] ?? Coins
            return (
              <div key={d.key} className="rounded-card bg-card px-4 py-3 shadow-card">
                <div className="flex items-center gap-3">
                  <Icon size={20} className="shrink-0 text-brand" />
                  <div className="min-w-0 flex-1">
                    <select
                      value={`${d.kind}:${d.category}`}
                      onChange={(e) => {
                        const [kind, category] = e.target.value.split(':') as [
                          CategoryGroup,
                          string,
                        ]
                        setDrafts((prev) =>
                          prev!.map((x) => (x.key === d.key ? { ...x, kind, category } : x)),
                        )
                      }}
                      className={`w-full appearance-none bg-transparent text-[15px] font-bold outline-none ${
                        d.matched ? 'text-ink' : 'text-amber-600'
                      }`}
                    >
                      {expense.map((g) => (
                        <optgroup key={g.kind} label={g.label}>
                          {g.cats.map((c) => (
                            <option key={c} value={`${g.kind}:${c}`}>
                              {catOptionLabel(g.kind, c)}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>
                  <input
                    inputMode="numeric"
                    value={formatComma(d.amount)}
                    onChange={(e) => {
                      const v = Math.min(
                        Number(e.target.value.replace(/[^\d]/g, '')) || 0,
                        999_999_999,
                      )
                      setDrafts((prev) =>
                        prev!.map((x) => (x.key === d.key ? { ...x, amount: v } : x)),
                      )
                    }}
                    className="tnum w-[7.5rem] shrink-0 rounded-btn border border-line bg-white px-2 py-1.5 text-right text-[15px] font-bold text-ink outline-none focus:border-brand"
                  />
                  <span className="text-[13px] text-sub">원</span>
                  <button
                    onClick={() => {
                      setRemoved({ entry: d, at: drafts.indexOf(d) })
                      setDrafts((prev) => prev!.filter((x) => x.key !== d.key))
                    }}
                    aria-label="삭제"
                    className="tap shrink-0 text-cap active:text-ink"
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
                {d.date !== undefined && (
                  <input
                    type="date"
                    value={d.date}
                    max={today}
                    onChange={(e) =>
                      setDrafts((prev) =>
                        prev!.map((x) =>
                          x.key === d.key ? { ...x, date: e.target.value || logDate } : x,
                        ),
                      )
                    }
                    aria-label={`${d.category} 날짜`}
                    className="tnum mt-2 w-full rounded-btn border border-line bg-white px-3 py-1.5 text-[13px] text-ink outline-none focus:border-brand"
                  />
                )}
                <input
                  value={d.note ?? ''}
                  onChange={(e) =>
                    setDrafts((prev) =>
                      prev!.map((x) => (x.key === d.key ? { ...x, note: e.target.value } : x)),
                    )
                  }
                  maxLength={NOTE_MAX}
                  placeholder="메모 (선택) 예: 친구 생일 선물"
                  aria-label={`${d.category} 메모`}
                  className="mt-2 w-full rounded-btn border border-line bg-white px-3 py-1.5 text-[13px] text-ink outline-none placeholder:text-cap focus:border-brand"
                />
                {(d.kind === 'variable' || d.kind === 'fixed') && cardOwner !== 'cash' && (
                  <button
                    onClick={() =>
                      setDrafts((prev) =>
                        prev!.map((x) => (x.key === d.key ? { ...x, cash: !x.cash } : x)),
                      )
                    }
                    aria-pressed={!!d.cash}
                    className={`tap mt-2 rounded-full px-3 py-1 text-[12px] font-bold ${
                      d.cash ? 'bg-ink text-white' : 'bg-bg text-sub active:bg-line'
                    }`}
                  >
                    {d.cash
                      ? '현금으로 냈어요'
                      : `${memberNames[cardOwner - 1]} 카드 · 현금이면 눌러요`}
                  </button>
                )}
                {d.minus && (
                  <p className="mt-1.5 text-[12px] text-amber-600">
                    쓴 돈으로 적어요. 돌려받은 돈이면 휴지통을 눌러 빼 주세요
                  </p>
                )}
                {d.unsure && (
                  <p className="mt-1.5 text-[12px] text-amber-600">
                    캡처가 흐려서 금액·날짜를 한 번 더 봐 주세요
                  </p>
                )}
                {d.dateNote && (
                  <p className="mt-1.5 text-[12px] text-amber-600">
                    {d.dateNote}. 날짜가 맞는지 봐 주세요
                  </p>
                )}
                {!d.matched && (
                  <p className="mt-1.5 text-[12px] text-amber-600">
                    어디에 쓴 건지 몰라 '{d.category}'에 넣었어요. 종류를 고쳐 주시면 다음부터
                    기억해요.
                  </p>
                )}
              </div>
            )
          })}

          {categories.variable.includes('외식') &&
            drafts.some((d) => ['식비', '외식', '배달', '카페'].includes(d.category)) && (
              <p className="px-1 text-[12px] leading-relaxed text-cap">
                식비는 사 와서 먹은 것, 외식은 나가서 먹은 것, 카페는{' '}
                <span className="whitespace-nowrap">커피·디저트예요</span>
              </p>
            )}
          {dupSkipped.length > 0 && (
            <p className="px-1 text-[12px] text-cap">
              이미 적혀 있어서 뺀 것: {dupSkipped.join(' / ')}
            </p>
          )}
          {leftNotes.map((t) => (
            <p key={t} className="px-1 text-[12px] text-amber-600">
              {t}
            </p>
          ))}
          {skipped.length > 0 && (
            <p className="px-1 text-[12px] text-cap">
              금액이 없어 건너뛴 부분: {skipped.join(' / ')}
            </p>
          )}
        </div>
        <BottomBar>
          {removed && (
            <div
              role="status"
              className="absolute inset-x-5 bottom-full mb-2 flex items-center justify-between gap-3 rounded-btn bg-ink py-1 pl-4 pr-2 text-white shadow-lg"
            >
              <span className="min-w-0 py-1.5 text-[13.5px] leading-snug">
                {removed.entry.note || removed.entry.category}{' '}
                <span className="tnum whitespace-nowrap">{formatWon(removed.entry.amount)}</span>{' '}
                뺐어요
              </span>
              <button
                onClick={undoRemove}
                className="h-11 shrink-0 rounded-btn px-3 text-[13.5px] font-bold underline underline-offset-2 active:opacity-60"
              >
                되돌리기
              </button>
            </div>
          )}
          {/* 합계도 보고 누르게 (2026-12-22) */}
          <p className="tnum mb-2 text-center text-[13.5px] font-bold text-ink">
            {[
              ['나간 돈', drafts.filter((d) => d.kind !== 'income')] as const,
              ['들어온 돈', drafts.filter((d) => d.kind === 'income')] as const,
            ]
              .filter(([, l]) => l.length > 0)
              .map(([t, l]) => `${t} ${formatWon(l.reduce((s, d) => s + d.amount, 0))}`)
              .join(' · ')}
          </p>
          <button
            onClick={saveDrafts}
            disabled={drafts.length === 0 || drafts.some((d) => d.amount <= 0)}
            className="h-14 w-full rounded-btn bg-brand text-[16px] font-bold text-white shadow-cta active:bg-brand-dark disabled:opacity-40"
          >
            {drafts.length}건 기록하기
          </button>
        </BottomBar>
      </Frame>
    )
  }

  // ── 버튼 모드: 금액 입력 (기존 숫자패드) ─────
  if (mode === 'picker' && sel) {
    const save = () => {
      if (!sel || amount <= 0) return
      finishSave([
        {
          category: sel.category,
          kind: sel.kind,
          amount,
          note: note.trim() || undefined,
        },
      ])
    }
    return (
      <Frame>
        <Top onBack={() => setSel(null)} title={sel.category} />
        {pastDateBanner}
        <div className="flex flex-1 flex-col px-5">
          <p className="tnum py-6 text-center text-[36px] font-extrabold text-ink">
            {amount === 0 ? <span className="text-cap">0</span> : formatComma(amount)}
            <span className="ml-1 text-[20px] font-bold text-sub">원</span>
          </p>

          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={NOTE_MAX}
            placeholder="메모 남기기 (선택)"
            aria-label="메모"
            className="mb-3 w-full rounded-btn border border-line bg-white px-4 py-3 text-center text-[14px] text-ink outline-none focus:border-brand placeholder:text-cap"
          />

          <div className="mb-3 flex justify-center gap-2">
            {QUICK_CHIPS.map((v) => (
              <button
                key={v}
                onClick={() => setAmount((a) => Math.min(a + v, 999_999_999))}
                className="rounded-full bg-card px-3.5 py-2 text-[13px] font-bold text-ink shadow-card active:bg-line"
              >
                +{formatComma(v)}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', '⌫'].map((d) => (
              <button
                key={d}
                onClick={() => tapDigit(d)}
                aria-label={d === '⌫' ? '한 글자 지우기' : d}
                className="flex h-16 items-center justify-center rounded-card bg-card text-[22px] font-bold text-ink shadow-card active:bg-line"
              >
                {d === '⌫' ? <Delete size={22} /> : d}
              </button>
            ))}
          </div>
        </div>
        <BottomBar>
          <button
            onClick={save}
            disabled={amount <= 0}
            className="h-14 w-full rounded-btn bg-brand text-[16px] font-bold text-white shadow-cta active:bg-brand-dark disabled:opacity-40"
          >
            기록하기
          </button>
        </BottomBar>
      </Frame>
    )
  }

  // ── 버튼 모드: 카테고리 그리드 (기존) ────────
  if (mode === 'picker') {
    return (
      <Frame>
        <Top onBack={() => setMode('text')} title="무엇에 썼나요?" />
        {pastDateBanner}
        <div className="flex-1 space-y-5 px-5 pb-10 pt-1">
          <WeeklyCostCard confessions={confessions} />
          {groups.map(
            (g) =>
              g.cats.length > 0 && (
                <section key={g.kind}>
                  <p className="mb-2 px-1 text-[13px] font-bold text-sub">{g.title}</p>
                  <div className="grid grid-cols-4 gap-2">
                    {g.cats.map((cat) => {
                      const Icon = ICONS[cat] ?? Coins
                      return (
                        <button
                          key={cat}
                          onClick={() => setSel({ kind: g.kind, category: cat })}
                          className="flex flex-col items-center gap-1.5 rounded-card bg-card px-1 py-3 shadow-card transition-transform active:scale-95"
                        >
                          <Icon size={22} className="text-brand" />
                          <span className="w-full truncate text-center text-[12px] font-medium text-ink">
                            {cat}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </section>
              ),
          )}
        </div>
      </Frame>
    )
  }

  // ── 줄글 입력 (기본 화면) ────────────────────
  return (
    <Frame>
      <Top
        onBack={() => navigate('/')}
        title="오늘 뭐에 썼나요?"
        subtitle="쓴 돈도 들어온 돈도 한 번에 적어 주세요. 항목별로 나눠 기록해요"
      />
      <div className="flex-1 space-y-4 px-5 pb-10 pt-1">
        {/* 적는 칸이 맨 위 — 요약 카드에 밀려 첫 화면에 안 보였다 (2027-01-02) */}
        <div className="rounded-card bg-card p-3 shadow-card">
          <textarea
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value)
              if (parseMsg) setParseMsg(null)
            }}
            rows={4}
            placeholder={'"점심 9천원, 커피 5,500원, 월급 300만원"\n이라고 말해 보세요'}
            className="w-full resize-none bg-transparent text-[15px] leading-relaxed text-ink outline-none placeholder:text-cap"
          />
          <div className="mt-1 flex items-center gap-4">
            {/* 폭 320에선 두 버튼을 위아래로 — 옆으로 두면 '버튼으로/고르기'로 꺾인다 */}
            <div className="flex flex-col items-start gap-x-4 gap-y-3 min-[360px]:flex-row">
              <button
                onClick={() => setMode('picker')}
                className="tap flex items-center gap-1.5 text-[13px] font-bold text-sub active:text-ink"
              >
                <Keyboard size={15} /> 버튼으로 고르기
              </button>
              <button
                onClick={() => fileRef.current?.click()}
                disabled={capturing}
                className="tap flex items-center gap-1.5 text-[13px] font-bold text-sub active:text-ink disabled:opacity-50"
              >
                <ImagePlus size={15} /> {capturing ? '읽는 중…' : '캡처로 적기'}
              </button>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              hidden
              aria-label="캡처 사진 고르기"
              onChange={(e) => {
                const files = [...(e.target.files ?? [])]
                if (files.length) void runCapture(files)
              }}
            />
            <span className="flex-1" />
            {SR && (
              <button
                onClick={toggleMic}
                aria-label="음성으로 입력"
                className={`flex h-11 w-11 items-center justify-center rounded-full shadow-card transition-colors ${
                  listening
                    ? 'animate-pulse bg-red-500 text-white'
                    : 'bg-brand text-white active:bg-brand-dark'
                }`}
              >
                <Mic size={19} />
              </button>
            )}
          </div>
          <p className="mt-2 text-[11.5px] text-cap">캡처는 한 번에 {MAX_SHOTS}장까지 올릴 수 있어요</p>
        </div>

        {listening && (
          <p className="text-center text-[13px] font-bold text-red-500">
            듣고 있어요… 말이 끝나면 자동으로 적어요
          </p>
        )}
        {!listening && micError && (
          <p role="alert" className="px-1 text-[13px] font-bold text-amber-600">
            {micError}
          </p>
        )}
        {capturing && (
          <p className="text-center text-[13px] font-bold text-brand">
            캡처를 읽고 있어요… 15초쯤 걸려요
          </p>
        )}
        {parseMsg && <p className="px-1 text-[13px] font-bold text-amber-600">{parseMsg}</p>}

        {askMe && (
          <div className="rounded-card bg-brand/10 px-4 py-3.5">
            <p className="text-[14px] font-bold text-ink">나는 누구예요?</p>
            <p className="mt-0.5 text-[12.5px] text-sub">고른 사람 이름으로 기록돼요</p>
            <div className="mt-2.5 flex gap-2">
              {([1, 2] as const).map((no) => (
                <button
                  key={no}
                  onClick={() => chooseMe(no)}
                  className="h-11 min-w-0 flex-1 truncate rounded-btn bg-white text-[14px] font-bold text-ink shadow-card active:bg-line"
                >
                  나는 {memberNames[no - 1]}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 언제 쓴 건지 — 며칠 밀렸으면 지난 날짜로 적을 수 있다 */}
        <div className="flex items-center gap-2 rounded-card bg-card px-4 py-3 shadow-card">
          <span className="shrink-0 text-[13px] font-bold text-sub">언제 쓴 건가요?</span>
          <input
            type="date"
            value={logDate}
            max={today}
            onChange={(e) => setLogDate(e.target.value || today)}
            className="tnum min-w-0 flex-1 rounded-btn border border-line bg-white px-2.5 py-1.5 text-[13.5px] text-ink outline-none focus:border-brand"
          />
          {logDate !== today && (
            <button
              onClick={() => setLogDate(today)}
              className="tap shrink-0 rounded-full bg-brand/10 px-2.5 py-1 text-[12px] font-bold text-brand active:bg-brand/20"
            >
              오늘로
            </button>
          )}
        </div>

        {/* 누가 썼는지 + 누구 카드로 썼는지.
            배우자 몫을 대신 적을 수 있어야 한다 — 한 사람이 몰아서 적는 집이 대부분이다.
            이름이 길어도 '카드'까지 보이게 물음은 버튼 위에 두고, 넘치면 두 줄로 (2027-01-02) */}
        <div className="space-y-2.5 rounded-card bg-card px-4 py-3 shadow-card">
          <div>
            <span className="mb-1.5 block text-[13px] font-bold text-sub">누가 썼어요?</span>
            <div className="flex gap-1.5">
              {([1, 2, 'shared'] as const).map((m) => {
                const label = m === 'shared' ? '공동' : memberNames[m - 1]
                return (
                  <button
                    key={m}
                    onClick={() => pickSpender(m)}
                    aria-label={`쓴 사람 ${label}`}
                    aria-pressed={spender === m}
                    className={`min-h-[44px] min-w-0 flex-1 rounded-btn px-1 py-1.5 text-[13px] font-bold leading-snug transition-colors ${
                      spender === m ? 'bg-brand text-white' : 'bg-bg text-sub active:bg-line'
                    }`}
                  >
                    {label}
                    {/* 세 칸이라 좁다 — '(나)'는 이름이 짧을 때만 붙인다 */}
                    {memberNo === m && label.length <= 3 && ' (나)'}
                  </button>
                )
              })}
            </div>
          </div>
          <div>
            <span className="mb-1.5 block text-[13px] font-bold text-sub">어떻게 냈어요?</span>
            <div className="flex gap-1.5">
              {([1, 2, 'cash'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => pickCardOwner(m)}
                  aria-label={m === 'cash' ? '현금으로 냄' : `카드 주인 ${memberNames[m - 1]}`}
                  aria-pressed={cardOwner === m}
                  className={`min-h-[44px] min-w-0 flex-1 rounded-btn px-1 py-1.5 text-[13px] font-bold leading-snug transition-colors ${
                    cardOwner === m ? 'bg-ink text-white' : 'bg-bg text-sub active:bg-line'
                  }`}
                >
                  {m === 'cash' ? '현금' : `${memberNames[m - 1]} 카드`}
                </button>
              ))}
            </div>
          </div>
          <p className="text-[11.5px] leading-relaxed text-cap">
            {spender === 'shared'
              ? '공동 지출로 적혀요. 정산할 땐 적은 사람 항목으로 들어가요'
              : spender === memberNo
                ? confessions.every((c) => !c.shared && c.memberNo === memberNo)
                  ? '혼자 쓰면 여기는 그대로 두고 적으면 돼요'
                  : '연말정산 카드 공제는 명의자별로 계산해요. 쌓이면 유리한 카드가 나와요'
                : `${spenderLabel} 지출로 적혀요. 대신 적어주셔도 괜찮아요`}
          </p>
        </div>

        {/* 무지출 — 안 쓴 날도 기록해야 연속이 안 끊긴다 */}
        {!confessedToday && (
          <button
            onClick={saveNoSpend}
            className="flex w-full items-center justify-between rounded-card bg-card px-4 py-3.5 text-left shadow-card active:bg-line"
          >
            <span>
              <span className="block text-[14px] font-bold text-ink">
                🍚 {logDate === today ? '오늘은' : '이 날은'} 안 썼어요
              </span>
              {/* 이름 뒤에 조사를 붙이면 받침에 따라 틀린다 — 이름만 두고 뗀다 */}
              <span className="mt-0.5 block text-[12px] text-sub">
                0원도 기록이에요. {spenderLabel} 연속 일수는 이어져요
              </span>
            </span>
            <ChevronRight size={18} className="shrink-0 text-cap" />
          </button>
        )}

        {/* 결제 알림으로 바로 적은 것 (2026-12-20) */}
        <AutoLogNotice />
        <MonthSpendCard key={memberNo ?? 0} ym={logYm} />
        <WeeklyCostCard confessions={confessions} />

        {/* 매달 나가는 돈·할부 (2026-12-22 의견 6건) */}
        <MonthlySpends />

        {/* 우리집 기록 (처음엔 최근 14일, 더 보기로 30일씩) — 잘못 쓴 건 여기서 바로 고치거나 지운다 */}
        {/* 최근 14일에 기록이 없어도 '지난 기록 더 보기'는 보여야 한다 (2026-11-19 점검) */}
        {(recentByDate.length > 0 || hasOlder || confView === 'calendar') && (
          <div className="rounded-card bg-card px-4 py-3.5 shadow-card">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="min-w-0 text-[13px] font-bold text-cap">
                우리집 기록 <span className="font-medium">· 눌러서 고쳐요</span>
              </p>
              <div className="flex shrink-0 gap-0.5 rounded-full bg-bg p-0.5" role="tablist">
                {(['list', 'calendar'] as const).map((v) => (
                  <button
                    key={v}
                    role="tab"
                    aria-selected={confView === v}
                    onClick={() => setConfView(v)}
                    className={`tap rounded-full px-3 py-1 text-[12px] font-bold ${
                      confView === v ? 'bg-white text-ink shadow-card' : 'text-sub'
                    }`}
                  >
                    {v === 'list' ? '목록' : '달력'}
                  </button>
                ))}
              </div>
            </div>
            {confView === 'calendar' ? (
              <div>
                <p className="tnum mb-2 text-[12.5px] text-sub">
                  <span className="inline-block">
                    {Number(calYm.slice(5, 7))}월 우리집이 쓴 돈{' '}
                    <b className="text-ink">{formatWon(calOut)}</b>
                  </span>
                  {calIn > 0 && (
                    <span className="inline-block">
                      <span className="whitespace-pre"> · </span>들어온 돈{' '}
                      <b className="text-brand">{formatWon(calIn)}</b>
                    </span>
                  )}
                  <span className="block text-[12px] text-cap">{periodLabel(calYm)}</span>
                </p>
                <MonthCalendar
                  ym={calYm}
                  days={calDays}
                  marks={calMarks}
                  selected={calDayIn}
                  onPick={setCalDay}
                  today={today}
                  onMonth={(v) => {
                    setCalYm(v)
                    setCalDay(null)
                  }}
                />
                <p className="mt-1.5 text-[11.5px] text-cap">
                  − 쓴 돈(변동·고정) · <span className="text-brand">+</span> 들어온 돈 ·{' '}
                  <span className="text-rose-500">♥</span> 무지출 · 저축·투자는 빼고 셌어요
                </p>
                {calDayIn && (
                  <div className="mt-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[12.5px] font-bold text-sub">
                        {Number(calDayIn.slice(5, 7))}월 {Number(calDayIn.slice(8, 10))}일 기록
                      </p>
                      {calDayIn <= today && (
                        <button
                          onClick={() => {
                            setLogDate(calDayIn)
                            try {
                              window.scrollTo({ top: 0, behavior: 'smooth' })
                            } catch {
                              /* 못 올려도 그대로 */
                            }
                          }}
                          className="tap shrink-0 rounded-full bg-bg px-2.5 py-1 text-[12px] font-bold text-sub active:bg-line"
                        >
                          이 날로 적기
                        </button>
                      )}
                    </div>
                    {calDayList.length === 0 ? (
                      <p className="py-2 text-[13px] text-sub">이 날은 기록이 없어요</p>
                    ) : (
                      // 그날 기록도 엑셀 표 — 칸에서 바로 고친다 (2026-11-26 결영 요청)
                      <ConfessTable
                        rows={calDayList}
                        filter={calF}
                        onFilter={setCalF}
                        today={today}
                        categories={categories}
                        memberNames={memberNames}
                        profile={profile}
                        onUpdate={updateConfession}
                        onRemove={removeConfession}
                      />
                    )}
                  </div>
                )}
              </div>
            ) : (
              <>
                {recentByDate.length === 0 && (
                  <p className="py-2 text-[13px] text-sub">{sinceLabel}부터는 기록이 없어요</p>
                )}
                {/* 엑셀처럼 표로 (2026-11-25 결영 요청: "여기도") — 날짜는 칸으로 */}
                {recent.length > 0 && (
                  <ConfessTable
                    rows={recent}
                    filter={recF}
                    onFilter={setRecF}
                    sumMonth={logYm}
                    today={today}
                    categories={categories}
                    memberNames={memberNames}
                    profile={profile}
                    onUpdate={updateConfession}
                    onRemove={removeConfession}
                  />
                )}
                {hasOlder && (
                  <button
                    onClick={showMore}
                    className="mt-3 w-full rounded-btn bg-bg py-2.5 text-[13px] font-bold text-sub active:bg-line"
                  >
                    지난 기록 더 보기 · 지금 {sinceLabel}부터
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>
      <BottomBar>
        <button
          onClick={runParse}
          disabled={!draft.trim()}
          className="h-14 w-full rounded-btn bg-brand text-[16px] font-bold text-white shadow-cta active:bg-brand-dark disabled:opacity-40"
        >
          확인하기
        </button>
      </BottomBar>
    </Frame>
  )
}

// ── 레이아웃 헬퍼 ─────────────────────────────
function Frame({ children }: { children: React.ReactNode }) {
  // PC: 왼쪽 메뉴 + 가운데 720px (2026-10-06)
  return (
    <PcShell active="/monthly">
      <div className="flex min-h-screen justify-center bg-frame lg:bg-bg">
        <div className="relative flex min-h-screen w-full max-w-app flex-col bg-bg pb-[calc(7rem+env(safe-area-inset-bottom))] shadow-[0_0_60px_rgba(0,0,0,0.06)] lg:max-w-[720px] lg:shadow-none">
          {children}
        </div>
      </div>
    </PcShell>
  )
}

function Top({
  onBack,
  title,
  subtitle,
}: {
  onBack: () => void
  title: string
  subtitle?: string
}) {
  return (
    <div className="sticky top-0 z-20 bg-bg px-5 pb-3 pt-4">
      <button onClick={onBack} className="tap mb-2 text-ink active:opacity-60" aria-label="뒤로">
        <ChevronLeft size={26} />
      </button>
      <h1 className="text-[22px] font-extrabold text-ink">{title}</h1>
      {subtitle && <p className="mt-1 text-[13px] text-sub">{subtitle}</p>}
    </div>
  )
}

function BottomBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed bottom-0 left-1/2 z-20 w-full max-w-app -translate-x-1/2 border-t border-line/60 bg-bg/95 px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur lg:left-[calc(50%+110px)] lg:max-w-[720px]">
      {children}
    </div>
  )
}
