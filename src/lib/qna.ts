import { supabase } from './supabase'
import { genId } from './carryover'
import { shareText } from './native'

/**
 * 결영이네에게 텔레그램으로 알린다 (2026-10-21, supabase/functions/notify-staff).
 * 내용은 보내지 않고 행 번호만 — 함수가 DB에서 직접 읽어서 알린다. 실패해도 저장은 그대로 둔다.
 */
function notifyStaff(table: 'consult_requests' | 'questions', id: string) {
  try {
    void supabase.functions.invoke('notify-staff', { body: { table, id } }).catch(() => {})
  } catch {
    // 알림이 안 가도 신청·질문은 저장돼 있다 — 설정 › 결영이네 답변에서 본다
  }
}

/**
 * 묻고 답하기 (2026-10-21) — 질문은 로그인한 사람 누구나, 답은 결영이네(staff 명단)만.
 * 답 달린 질문은 로그인 없이도 읽혀서 유튜브·인스타에 링크로 걸 수 있다. 서버 규칙은 supabase/qna.sql.
 */
export type QnaCategory = 'stock' | 'home' | 'sns' | 'couple'

export const QNA_CATEGORIES: { key: QnaCategory; label: string; tone: string }[] = [
  { key: 'stock', label: '주식', tone: 'bg-emerald-50 text-emerald-700' },
  { key: 'home', label: '내집마련', tone: 'bg-brand/10 text-brand' },
  { key: 'sns', label: 'SNS 부수입', tone: 'bg-orange-50 text-orange-700' },
  { key: 'couple', label: '부부 돈 관리', tone: 'bg-pink-50 text-pink-600' },
]

/**
 * 질문 형식 (2026-10-21) — 분류를 고르면 내용 칸에 채워 준다. 빈칸만 채우면 답하기 좋은 질문이 된다.
 * 공통(우리집 상황) + 분류마다 꼭 필요한 줄.
 */
const COMMON = [
  '[우리집 상황]',
  '- 부부 나이: ',
  '- 월 실수령 (부부 합산): ',
  '- 모은 돈: ',
  '- 대출: ',
]
const ASK = ['', '[궁금한 것]', '- ']
export const QNA_TEMPLATES: Record<QnaCategory, string> = {
  stock: [...COMMON, '- 투자 경험: ', '- 투자하려는 금액: ', '- 그 돈을 쓸 시기: ', ...ASK].join(
    '\n',
  ),
  home: [
    ...COMMON,
    '- 지금 사는 곳 (전세·월세·자가): ',
    '- 관심 지역: ',
    '- 직장 위치: ',
    ...ASK,
  ].join('\n'),
  sns: [
    ...COMMON,
    '- 지금 계정 (주제·팔로워): ',
    '- 하루에 쓸 수 있는 시간: ',
    '- 해 보고 싶은 주제: ',
    ...ASK,
  ].join('\n'),
  couple: [
    ...COMMON,
    '- 각자 수입: ',
    '- 지금 돈 관리 방식 (합치기·각자·공동통장): ',
    '- 자녀·휴직 계획: ',
    ...ASK,
  ].join('\n'),
}
const TEMPLATE_SET = new Set(Object.values(QNA_TEMPLATES))
/** 손대지 않은 형식 그대로인지 — 분류를 바꾸면 새 형식으로 갈아 끼워도 되는지 */
export const isUntouchedTemplate = (body: string) => !body.trim() || TEMPLATE_SET.has(body)

export const categoryOf = (key: string) =>
  QNA_CATEGORIES.find((c) => c.key === key) ?? QNA_CATEGORIES[0]

export interface Question {
  id: string
  category: QnaCategory
  title: string
  body: string
  nickname: string
  answered: boolean
  hidden: boolean
  createdAt: string
  mine: boolean
}

export interface Answer {
  id: string
  authorName: string
  body: string
  createdAt: string
}

const ORIGIN = 'https://moabuli.com'
/** 공유 링크 — #이 없는 주소라 카톡·인스타에서도 깨지지 않는다(앱이 /#/qna/…로 옮긴다) */
export const qnaListLink = () => `${ORIGIN}/qna`
export const qnaLink = (id: string) => `${ORIGIN}/qna/${id}`

type Row = {
  id: string
  category: QnaCategory
  title: string
  body: string
  nickname: string
  answered: boolean
  hidden: boolean
  created_at: string
}

/**
 * 내가 쓴 질문 id들 (2026-12-08 보안 점검 확인 필요 12번).
 * 예전엔 질문마다 쓴 사람 계정 id(user_id)를 받아 와 '내 글'을 가렸는데, 그 칸이 로그인 안 한
 * 방문자에게까지 보여 익명 질문의 주인을 알아낼 수 있었다. 이제 서버가 내 것만 골라 준다.
 */
async function myQuestionIds(): Promise<Set<string>> {
  const { data } = await supabase.auth.getSession()
  if (!data.session) return new Set()
  try {
    const { data: ids, error } = await supabase.rpc('my_question_ids')
    if (error) return new Set()
    return new Set(
      ((ids ?? []) as (string | { id: string })[]).map((x) => (typeof x === 'string' ? x : x.id)),
    )
  } catch {
    return new Set()
  }
}

const toQuestion = (r: Row, mine: Set<string>): Question => ({
  id: r.id,
  category: r.category,
  title: r.title,
  body: r.body,
  nickname: r.nickname,
  answered: r.answered,
  hidden: r.hidden,
  createdAt: r.created_at,
  mine: mine.has(r.id),
})

export async function fetchQuestions(category?: QnaCategory): Promise<Question[]> {
  let q = supabase
    .from('questions')
    .select('id, category, title, body, nickname, answered, hidden, created_at')
    .order('created_at', { ascending: false })
    .limit(100)
  if (category) q = q.eq('category', category)
  const [{ data, error }, mine] = await Promise.all([q, myQuestionIds()])
  if (error) throw error
  return (data as Row[]).map((r) => toQuestion(r, mine))
}

export async function fetchQuestion(
  id: string,
): Promise<{ question: Question; answers: Answer[] } | null> {
  const [q, a, mine] = await Promise.all([
    supabase
      .from('questions')
      .select('id, category, title, body, nickname, answered, hidden, created_at')
      .eq('id', id)
      .maybeSingle(),
    supabase
      .from('answers')
      .select('id, author_name, body, created_at')
      .eq('question_id', id)
      .order('created_at'),
    myQuestionIds(),
  ])
  if (q.error) throw q.error
  if (!q.data) return null
  return {
    question: toQuestion(q.data as Row, mine),
    answers: (
      (a.data ?? []) as { id: string; author_name: string; body: string; created_at: string }[]
    ).map((r) => ({ id: r.id, authorName: r.author_name, body: r.body, createdAt: r.created_at })),
  }
}

export async function createQuestion(input: {
  category: QnaCategory
  title: string
  body: string
}): Promise<string> {
  const { data, error } = await supabase
    .from('questions')
    .insert({
      category: input.category,
      title: input.title.trim(),
      body: input.body.trim(),
      consent_at: new Date().toISOString(),
    })
    .select('id')
    .single()
  if (error) throw error
  const id = (data as { id: string }).id
  notifyStaff('questions', id)
  return id
}

export async function deleteQuestion(id: string) {
  const { error } = await supabase.from('questions').delete().eq('id', id)
  if (error) throw error
}

/** 답변하는 사람인지 (결영이네·남편) — 서버의 staff 명단으로 확인 */
export async function amIStaff(): Promise<boolean> {
  // 못 물어보면(오프라인·옛 DB) 그냥 일반 사용자로 — 화면이 깨지면 안 된다
  try {
    const { data, error } = await supabase.rpc('is_staff')
    return !error && data === true
  } catch {
    return false
  }
}

export async function addAnswer(questionId: string, body: string): Promise<void> {
  const { data: name } = await supabase.rpc('staff_name')
  const { error } = await supabase.from('answers').insert({
    question_id: questionId,
    body: body.trim(),
    author_name: (name as string | null) ?? '결영이네',
  })
  if (error) throw error
}

export async function deleteAnswer(id: string) {
  const { error } = await supabase.from('answers').delete().eq('id', id)
  if (error) throw error
}

export async function setQuestionHidden(id: string, hidden: boolean) {
  const { error } = await supabase.from('questions').update({ hidden }).eq('id', id)
  if (error) throw error
}

// ── 신고 (2026-12-29, 앱스토어 심사 1.2 — 남이 쓴 글이 보이는 자리엔 신고가 있어야 한다) ──

const REPORTED_KEY = 'moabuli-qna-reported'

/** 이 기기에서 신고한 질문 — 신고한 사람에게는 다시 보이지 않는다 */
export function reportedQuestions(): Set<string> {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(REPORTED_KEY) ?? '[]')
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
  } catch {
    return new Set()
  }
}

/** 신고는 의견(feedback)으로 들어온다 — 설정 › 받은 의견에서 보고 질문 화면에서 숨긴다 */
export async function reportQuestion(q: Pick<Question, 'id' | 'title'>): Promise<void> {
  const { data } = await supabase.auth.getSession()
  const userId = data.session?.user.id
  if (!userId) throw new Error('login')
  const { error } = await supabase.from('feedback').insert({
    user_id: userId,
    rating: null,
    message: `[질문 신고] ${q.title}\n${qnaLink(q.id)}`,
    screen: '묻고 답하기 신고',
    app_version: 'v1.0',
  })
  if (error) throw error
  try {
    localStorage.setItem(REPORTED_KEY, JSON.stringify([...reportedQuestions(), q.id].slice(-200)))
  } catch {
    // 저장을 못 해도 신고는 들어갔다
  }
}

/** 공유 시트 → 안 되면 복사 */
export async function shareLink(
  url: string,
  text: string,
): Promise<'shared' | 'copied' | 'failed'> {
  return shareText({ text, url })
}

// ── 1:1 상담 신청 ──────────────────────────────

export type ConsultPlan = 'basic' | 'premium' | 'undecided'

/** fit: 어떤 집이 고르면 좋은지 (2026-12-02 결영: "어떤 사람이 선택하면 좋은지 써주면 좋을 듯") */
export const CONSULT_PLANS: { key: ConsultPlan; title: string; desc: string; fit: string }[] = [
  {
    key: 'basic',
    title: '기본 상담',
    desc: '30만원 · 1시간 온라인',
    fit: '대출·청약·매매 중 뭘 먼저 할지 고민인 부부',
  },
  {
    key: 'premium',
    title: '프리미엄 상담',
    desc: '100만원 · 최대 3개월, 그전에 계약하면 계약한 날까지',
    fit: '몇 달 안에 집을 살 계획이고, 계약 전까지 같이 준비하고 싶은 부부',
  },
  {
    key: 'undecided',
    title: '아직 모르겠어요',
    desc: '상담하며 정할게요',
    fit: '우리 상황이 어느 쪽에 맞는지부터 이야기해 보고 싶은 부부',
  },
]

export const CONSULT_REGIONS = [
  '서울',
  '경기',
  '인천',
  '천안',
  '청주',
  '대전',
  '세종',
  '그 외 지역',
]

/**
 * 상담 전에 알아야 할 우리집 상황 (2026-10-21 — 원팀 '[신혼집] 1:1 상담 신청서'(Tally) 질문을 옮겼다).
 * 표 칸을 늘리지 않고 details(jsonb) 한 칸에 담는다 — 질문이 바뀌어도 SQL을 다시 안 돌려도 된다.
 */
export interface ConsultDetails {
  /** 부동산 공부 정도 */
  level: string
  /** 희망 상담 유형 (매매 / 앞으로의 방향성) */
  kinds: string[]
  /** 지금 사는 곳 — 지역(동네까지)·형태(전세·월세·자가·부모님 댁) */
  homeNow: string
  homeType: string
  /** 원 단위 금액 */
  cash: number
  maxBudget: number
  monthlyIncome: number
  maxInterest: number
  /** 지금 가진 자산 한 줄 (예적금·주식·보증금 등) */
  assets: string
  kids: string
  parents: string
  work: string
  /** 고민하는 단지 (선택) */
  complexes: string
}

export const CONSULT_LEVELS = [
  '공부한 지 꽤 되었어요',
  '기본적인 건 알아요',
  '아는 건 별로 없어요',
  '처음이에요',
]
export const CONSULT_KINDS = ['매매', '앞으로의 방향성']
export const HOME_TYPES = ['전세', '월세', '자가', '부모님 댁', '기타']

export async function createConsultRequest(input: {
  name: string
  contact: string
  plan: ConsultPlan
  region: string
  topic: string
  preferredTime?: string
  details?: ConsultDetails
}) {
  // 번호를 앱에서 정한다 — 로그인 없이 보낸 신청은 다시 읽을 수 없어서, 알림에 쓸 번호를 미리 쥐고 있어야 한다
  const id = genId()
  const { error } = await supabase.from('consult_requests').insert({
    id,
    name: input.name.trim(),
    contact: input.contact.trim(),
    plan: input.plan,
    region: input.region,
    topic: input.topic.trim(),
    preferred_time: input.preferredTime?.trim() || null,
    ...(input.details ? { details: input.details } : {}),
    consent_at: new Date().toISOString(),
  })
  if (error) throw error
  notifyStaff('consult_requests', id)
}

export interface ConsultRequest {
  id: string
  name: string
  contact: string
  plan: ConsultPlan
  region: string
  topic: string
  preferredTime: string | null
  details: ConsultDetails | null
  status: 'new' | 'contacted' | 'done' | 'canceled'
  createdAt: string
}

/**
 * 상담 신청의 추가 정보는 누구나(비로그인) 넣을 수 있는 칸이라 모양을 믿지 않는다 (보안 점검 13번, 2026-12-08).
 * 이상한 값 하나로 직원 상담함 화면 전체가 멈췄다 — 글자·숫자·목록으로 고쳐 읽고, 객체가 아니면 없는 것으로.
 */
export function safeConsultDetails(v: unknown): ConsultDetails | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const o = v as Record<string, unknown>
  const str = (x: unknown) => (typeof x === 'string' ? x : x == null ? '' : String(x)).slice(0, 500)
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : Number(x) || 0)
  return {
    level: str(o.level),
    kinds: Array.isArray(o.kinds) ? o.kinds.map(str) : o.kinds ? [str(o.kinds)] : [],
    homeNow: str(o.homeNow),
    homeType: str(o.homeType),
    cash: num(o.cash),
    maxBudget: num(o.maxBudget),
    monthlyIncome: num(o.monthlyIncome),
    maxInterest: num(o.maxInterest),
    assets: str(o.assets),
    kids: str(o.kids),
    parents: str(o.parents),
    work: str(o.work),
    complexes: str(o.complexes),
  }
}

export async function fetchConsultRequests(): Promise<ConsultRequest[]> {
  const { data, error } = await supabase
    .from('consult_requests')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    contact: r.contact,
    plan: r.plan,
    region: r.region,
    topic: r.topic,
    preferredTime: r.preferred_time,
    details: safeConsultDetails(r.details),
    status: r.status,
    createdAt: r.created_at,
  }))
}

export async function setConsultStatus(id: string, status: ConsultRequest['status']) {
  const { error } = await supabase.from('consult_requests').update({ status }).eq('id', id)
  if (error) throw error
}
