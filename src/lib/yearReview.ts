// ── 부부 연말회고 (#/year-review, 2026-12-27) ──
// 각자 폰에서 질문 4개 → 둘 다 끝나면 같이 보기 → 같이 질문 2개 → 그림 한 장.
import { SITE } from './site'

export const REVIEW_YEAR = 2026
export const PLAN_YEAR = REVIEW_YEAR + 1

export type Who = 'w' | 'h'
export const other = (x: Who): Who => (x === 'w' ? 'h' : 'w')
/** 조사까지 붙인 말 — '남편가' 같은 어색한 말이 안 나오게 */
export const NAME: Record<Who, { name: string; subject: string; to: string }> = {
  w: { name: '아내', subject: '아내가', to: '아내에게' },
  h: { name: '남편', subject: '남편이', to: '남편에게' },
}

/** 질문 4개 × 답 3칸 */
export type Answers = string[][]
export const SLOTS = 3
export const MAX_LEN = 40
export const emptyAnswers = (): Answers => [0, 1, 2, 3].map(() => Array<string>(SLOTS).fill(''))

export interface Question {
  title: string
  hint: string
  picks: string[]
}
export const questionsFor = (me: Who): Question[] => [
  {
    title: '올해 제일 좋았던 순간',
    hint: '생각나는 대로 3개까지 적어요',
    picks: ['여행 간 날', '결혼기념일', '아이와 보낸 날', '이사한 날', '적금 만기 된 날', '집에서 쉰 주말'],
  },
  {
    title: `${NAME[other(me)].subject} 올해 잘한 일`,
    hint: `둘 다 적으면 ${NAME[other(me)].name}도 볼 수 있어요`,
    picks: ['집안일', '저축', '육아', '운동', '내 얘기 들어주기', '부모님 챙기기'],
  },
  {
    title: '내년에도 계속할 것',
    hint: '올해 해 보니 좋았던 것을 적어요',
    picks: ['한 달에 한 번 돈 얘기', '월급날 바로 저축', '가계부 쓰기', '집밥 먹기', '같이 운동', '둘만의 시간'],
  },
  {
    title: '내년엔 그만할 것',
    hint: '돈이나 시간이 아까웠던 것을 적어요',
    picks: ['안 보는 구독', '야식 배달', '충동구매', '무이자 할부', '남의 집과 비교', '말 안 하고 큰돈 쓰기'],
  },
]
export const LAST = 4

/** 서버에서 온 값 — 모양이 달라도 화면이 안 죽게 3칸으로 맞춘다 */
export function toAnswers(raw: unknown): Answers {
  const a = Array.isArray(raw) ? raw : []
  return emptyAnswers().map((row, q) =>
    row.map((_, i) => {
      const v = Array.isArray(a[q]) ? (a[q] as unknown[])[i] : ''
      return typeof v === 'string' ? v : ''
    }),
  )
}
export const filled = (row: string[] | undefined) => (row ?? []).map((s) => s.trim()).filter(Boolean)
/** 빈칸은 빼고 보낸다 */
export const packAnswers = (a: Answers): Answers => a.map((row) => filled(row).map((s) => s.slice(0, MAX_LEN)))

const same = (s: string) => s.replace(/\s+/g, '').toLowerCase()
/** 둘 다 적은 답 (띄어쓰기는 달라도 같은 답) */
export const matchesOf = (a: string[] | undefined, b: string[] | undefined): string[] => {
  const theirs = new Set(filled(b).map(same))
  return uniq(filled(a).filter((s) => theirs.has(same(s))))
}
export const isMatch = (s: string, list: string[]) => list.some((m) => same(m) === same(s))
const uniq = (list: string[]) => list.filter((s, i) => list.findIndex((x) => same(x) === same(s)) === i)

/** 보기 누르기 — 있으면 빼고, 없으면 첫 빈칸에. 자리가 없으면 그대로 */
export function togglePick(row: string[], pick: string): string[] {
  const at = row.findIndex((s) => same(s) === same(pick))
  if (at >= 0) return row.map((s, i) => (i === at ? '' : s))
  const free = row.findIndex((s) => !s.trim())
  return free < 0 ? row : row.map((s, i) => (i === free ? pick : s))
}

// ── 같이 적는 칸 ──
export type Shared = Record<string, string>
export const WINS = [
  { key: 'win0', label: '모은 돈', example: '예: 1,200만원' },
  { key: 'win1', label: '줄인 돈', example: '예: 배달비 월 20만원' },
  { key: 'win2', label: '새로 시작한 것', example: '예: 연금저축 자동이체' },
  { key: 'win3', label: '끝낸 것', example: '예: 자동차 할부' },
]
export const GOALS = [0, 1, 2, 3, 4]
export type Owner = 'b' | Who
export const OWNER: Record<Owner, string> = { b: '같이', w: '아내', h: '남편' }
export const nextOwner = (o: Owner): Owner => (o === 'b' ? 'w' : o === 'w' ? 'h' : 'b')
export const ownerOf = (s: Shared, i: number): Owner => {
  const v = s[`who${i}`]
  return v === 'w' || v === 'h' ? v : 'b'
}
export const goalsOf = (s: Shared): { text: string; owner: Owner }[] =>
  GOALS.map((i) => ({ text: (s[`goal${i}`] ?? '').trim(), owner: ownerOf(s, i) })).filter((g) => g.text)
/** 둘째 줄부터 빈칸에 넣는다 — 맨 위는 제일 중요한 목표 자리. 이미 있거나 자리가 없으면 null */
export function addGoal(s: Shared, text: string): Shared | null {
  if (goalsOf(s).some((g) => same(g.text) === same(text))) return null
  const free = [...GOALS.slice(1), 0].find((i) => !(s[`goal${i}`] ?? '').trim())
  return free === undefined ? null : { [`goal${free}`]: text.slice(0, MAX_LEN), [`who${free}`]: 'b' }
}
/** 둘 다 그만하겠다고 한 것 → 목표 문장 */
export const stopGoal = (s: string) => `${s} 그만하기`.slice(0, MAX_LEN)

// ── 결과 그림 ──
/** 금액을 가린다: '1,200만원', '1억 2천', '20만원' → ○○원. '3만보'처럼 돈이 아닌 건 둔다 */
export const maskMoney = (s: string) =>
  s.replace(
    /\d[\d,.]*\s*[억만천백십]+(?:\s*\d[\d,.]*\s*[억만천백십]+)*(?!\s*[보번명장개])(?:\s*원)?|\d[\d,.]*\s*원/g,
    '○○원',
  )

export interface ReviewResult {
  boxes: { title: string; lines: string[] }[]
  goals: { text: string; owner: Owner }[]
}
export function resultOf(w: Answers, h: Answers, shared: Shared, hideMoney = false): ReviewResult {
  const m = (s: string) => (hideMoney ? maskMoney(s) : s)
  const best = [filled(w[0])[0], filled(h[0])[0], filled(w[0])[1], filled(h[0])[1]].filter(Boolean)
  const praise = [
    filled(w[1])[0] && `남편: ${filled(w[1])[0]}`,
    filled(h[1])[0] && `아내: ${filled(h[1])[0]}`,
  ].filter(Boolean) as string[]
  const wins = WINS.filter((x) => shared[x.key]?.trim()).map((x) => `${x.label}: ${shared[x.key].trim()}`)
  const stop = uniq([...matchesOf(w[3], h[3]), ...filled(w[3]), ...filled(h[3])])
  return {
    boxes: [
      { title: '제일 좋았던 순간', lines: uniq(best).slice(0, 3) },
      { title: '서로 잘한 일', lines: praise },
      { title: '올해 해낸 것', lines: wins },
      { title: '내년엔 그만할 것', lines: stop.slice(0, 3) },
    ].map((b) => ({ ...b, lines: b.lines.map(m) })),
    goals: goalsOf(shared).map((g) => ({ ...g, text: m(g.text) })),
  }
}

// ── 링크와 이 폰에 남기는 것 ──
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export interface Room {
  id: string
  me: Who
}
/**
 * 받는 사람용 링크. 번호는 # 뒤에 둔다 — 앞에 두면 웹 서버 기록에 남는다.
 * 앞의 /year-review 는 카톡이 미리보기 그림을 읽는 자리.
 */
export const inviteUrl = (id: string, to: Who) => `${SITE}/year-review#/year-review?r=${id}&me=${to}`
export function roomFromSearch(search: string): Room | null {
  const q = new URLSearchParams(search)
  const id = q.get('r') ?? ''
  if (!ID.test(id)) return null
  return { id: id.toLowerCase(), me: q.get('me') === 'w' ? 'w' : 'h' }
}
export function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16)) // 옛 아이폰
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const x = [...b].map((n) => n.toString(16).padStart(2, '0')).join('')
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`
}

const ROOM_KEY = 'moabuli.yearReview.room'
const DRAFT_KEY = 'moabuli.yearReview.draft'
const DONE_KEY = 'moabuli.yearReview.done'
const KEEP_KEY = 'moabuli.yearReview.keep' // 로그인하고 돌아오면 바로 보관
function read<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null') as T | null
  } catch {
    return null
  }
}
function write(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* 저장이 막힌 브라우저 — 링크로 다시 들어오면 된다 */
  }
}
export const readRoom = (): Room | null => {
  const r = read<Room>(ROOM_KEY)
  return r && ID.test(r.id) && (r.me === 'w' || r.me === 'h') ? { id: r.id, me: r.me } : null
}
export const writeRoom = (r: Room | null) => write(ROOM_KEY, r)
/** 아직 서버에 못 보낸 글 */
export const readDraft = (r: Room): Answers | null => {
  const d = read<Room & { answers: unknown }>(DRAFT_KEY)
  return d && d.id === r.id && d.me === r.me ? toAnswers(d.answers) : null
}
export const writeDraft = (r: Room | null, answers?: Answers) => write(DRAFT_KEY, r && { ...r, answers })
/** 결과까지 본 회고 — 홈 카드 글이 '결산 보기'로 바뀐다 */
export const isDone = (r: Room) => read<string>(DONE_KEY) === r.id
export const writeDone = (r: Room) => write(DONE_KEY, r.id)
export const readKeep = () => read<string>(KEEP_KEY)
export const writeKeep = (id: string | null) => write(KEEP_KEY, id)
