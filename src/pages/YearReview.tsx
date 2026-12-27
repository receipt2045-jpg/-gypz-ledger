import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import Card from '../components/Card'
import SiteFooter from '../components/SiteFooter'
import { shareText } from '../lib/native'
import { rememberLogin } from '../lib/preview'
import {
  addGoal, emptyAnswers, filled, GOALS, inviteUrl, isMatch, LAST, matchesOf, MAX_LEN, NAME, newId,
  nextOwner, other, OWNER, ownerOf, PLAN_YEAR, questionsFor, readDraft, readKeep, readRoom, resultOf,
  REVIEW_YEAR, roomFromSearch, stopGoal, togglePick, WINS, writeDone, writeDraft, writeKeep, writeRoom,
  type Answers, type Owner, type Room, type Shared, type Who,
} from '../lib/yearReview'
import {
  deleteReview, getReview, isSignedIn, keepReview, keptReviews, saveAnswers, saveShared,
  type KeptReview, type ReviewView,
} from '../lib/yearReviewDb'
import { drawYearReview, saveYearReview } from '../lib/yearReviewImage'

/**
 * 부부 연말회고 (2026-12-27) — 로그인 없이 열리는 공개 페이지.
 * 각자 자기 폰에서 질문 4개 → 둘 다 끝나면 같이 보기 → 같이 질문 2개 → 그림 한 장.
 * 결영: "서로 폰에서 적을 수 있게", "모아불리 디자인으로", 시작은 링크·보관은 로그인.
 */
type Page = 'write' | 'wait' | 'see' | 'wins' | 'goals' | 'result'
const NEXT =
  'flex h-[52px] w-full items-center justify-center rounded-btn bg-brand text-[16px] font-extrabold text-white active:opacity-90 disabled:opacity-50'
const TAG: Record<Owner, string> = {
  w: 'bg-[#FFE3EC] text-[#C2305F]',
  h: 'bg-[#E3EAFF] text-[#2F4AA8]',
  b: 'bg-brand/25 text-brand',
}
const RETURN_KEY = 'moabuli.returnTo' // App onSignedIn 이 읽고 이 페이지로 돌려보냄
const SAVE_ERROR = '저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.'

const Tag = ({ who }: { who: Owner }) => (
  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[12.5px] font-extrabold ${TAG[who]}`}>{OWNER[who]}</span>
)

export default function YearReview() {
  const { search, state } = useLocation()
  const navigate = useNavigate()
  const [room, setRoom] = useState<Room | null>(null)
  const [invited, setInvited] = useState(false) // 링크로 막 들어온 사람 — 인사부터
  const [phase, setPhase] = useState<'loading' | 'failed' | 'ready'>('loading')
  const [data, setData] = useState<ReviewView | null>(null)
  const [answers, setAnswers] = useState<Answers>(emptyAnswers)
  const [q, setQ] = useState(0)
  const [page, setPage] = useState<Page>('write')
  const [shared, setShared] = useState<Shared>({})
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [kept, setKept] = useState<KeptReview[]>([])
  const dirty = useRef<Shared>({}) // 아직 서버에 못 보낸 같이 적기 칸
  const timer = useRef<ReturnType<typeof setTimeout>>()

  const go = useCallback((p: Page) => {
    setNote('')
    setPage(p)
    window.scrollTo?.(0, 0)
  }, [])

  const receive = useCallback((v: ReviewView) => {
    setData(v)
    setShared({ ...v.shared, ...dirty.current })
  }, [])

  const load = useCallback(async (r: Room, fromLink: boolean) => {
    setPhase('loading')
    const v = await getReview(r).catch(() => 'failed' as const)
    if (v === 'failed') return setPhase('failed')
    const draft = readDraft(r)
    dirty.current = {}
    setRoom(r)
    writeRoom(r)
    setData(v)
    setShared(v?.shared ?? {})
    setAnswers(draft ?? v?.mine ?? emptyAnswers())
    const step = v?.myStep ?? 0
    setQ(Math.min(step, LAST - 1))
    setInvited(fromLink && step === 0 && !draft)
    setPage(step < LAST ? 'write' : !v?.theirs ? 'wait' : v.shared.goal0 ? 'result' : 'see')
    setPhase('ready')
  }, [])

  // 처음: 링크 → 이 폰에서 하던 것 → 시작 화면
  useEffect(() => {
    const saved = readRoom()
    const link = roomFromSearch(search)
    // 보낸 사람이 자기 링크를 눌러도 배우자로 바뀌지 않게
    const r = link ? (saved?.id === link.id ? saved : link) : saved
    if (r) void load(r, !!link)
    else {
      setPhase('ready')
      void isSignedIn()
        .then((on) => (on ? keptReviews() : []))
        .then(setKept)
        .catch(() => undefined)
    }
  }, [search, load])

  useEffect(() => {
    if (room && page === 'result') writeDone(room)
  }, [room, page])

  // 상대가 적는 걸 따라간다 — 기다릴 때와 같이 적을 때만
  const follow = phase === 'ready' && !!room && ['wait', 'wins', 'goals', 'result'].includes(page)
  useEffect(() => {
    if (!follow || !room) return
    let alive = true
    const pull = () => {
      if (document.hidden) return
      void getReview(room)
        .then((v) => alive && v && v !== 'failed' && receive(v))
        .catch(() => undefined)
    }
    const iv = setInterval(pull, 4000)
    window.addEventListener('focus', pull)
    return () => {
      alive = false
      clearInterval(iv)
      window.removeEventListener('focus', pull)
    }
  }, [follow, room, receive])

  const flush = useCallback(async (): Promise<boolean> => {
    clearTimeout(timer.current)
    const patch = { ...dirty.current }
    if (!room || !Object.keys(patch).length) return true
    const v = await saveShared(room, patch).catch(() => null)
    if (!v) {
      setNote(SAVE_ERROR)
      return false
    }
    for (const k of Object.keys(patch)) if (dirty.current[k] === patch[k]) delete dirty.current[k]
    setNote('')
    receive(v)
    return true
  }, [room, receive])
  useEffect(() => () => clearTimeout(timer.current), [])

  const editShared = (patch: Shared) => {
    dirty.current = { ...dirty.current, ...patch }
    setShared((s) => ({ ...s, ...patch }))
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void flush(), 600)
  }

  const invite = async (r: Room) => {
    const to = other(r.me)
    const res = await shareText({
      title: '부부 연말회고',
      text: `우리 ${REVIEW_YEAR}년 연말회고 같이 하자. 질문 4개만 적으면 돼!`,
      url: inviteUrl(r.id, to),
    })
    if (res === 'copied') setNote(`링크를 복사했어요. ${NAME[to].to} 붙여넣어 보내 주세요.`)
    if (res === 'failed') setNote('링크를 보내지 못했어요. 다시 눌러 주세요.')
    return res
  }

  const start = async (me: Who, id: string) => {
    const r = { id, me }
    setBusy(true)
    setNote('')
    // 공유 창은 누른 바로 그때만 열려서 저장과 같이 시작한다
    const [sent, v] = await Promise.all([invite(r), saveAnswers(r, emptyAnswers(), 0).catch(() => null)])
    setBusy(false)
    if (!v) return setNote('지금은 시작할 수 없어요. 보낸 링크는 잠시 뒤 다시 보내 주세요.')
    if (sent === 'failed') return
    writeRoom(r)
    setRoom(r)
    setData(v)
    setQ(0)
    setPage('write')
    window.scrollTo?.(0, 0)
  }

  const setRow = (row: string[]) => {
    if (!room) return
    const next = answers.map((a, i) => (i === q ? row : a))
    setAnswers(next)
    writeDraft(room, next)
  }

  const nextQuestion = async () => {
    if (!room) return
    setBusy(true)
    const v = await saveAnswers(room, answers, q + 1).catch(() => null)
    setBusy(false)
    if (!v) return setNote(SAVE_ERROR)
    writeDraft(null)
    setData(v)
    if (q + 1 < LAST) {
      setQ(q + 1)
      go('write')
    } else go(v.theirs ? 'see' : 'wait')
  }

  const wipe = async () => {
    if (!room || !window.confirm('둘이 적은 답을 모두 지울까요? 배우자 폰에서도 지워지고, 되돌릴 수 없어요.')) return
    if (!(await deleteReview(room.id).catch(() => false)))
      return setNote('지우지 못했어요. 로그인하고 보관한 회고는 보관한 사람만 지울 수 있어요.')
    clearTimeout(timer.current)
    dirty.current = {}
    writeDraft(null)
    writeRoom(null)
    setRoom(null)
    setData(null)
    setAnswers(emptyAnswers())
    setShared({})
    setNote('')
    navigate('/year-review', { replace: true })
  }

  const back = () => {
    if (room && !invited) {
      if (page === 'write' && q > 0) return setQ(q - 1)
      if (page === 'wins') return void flush().then((ok) => ok && go('see'))
      if (page === 'goals') return void flush().then((ok) => ok && go('wins'))
      if (page === 'result') return go('goals')
    }
    navigate((state as { from?: string } | null)?.from === 'home' ? '/' : '/share')
  }

  const pair = useMemo(() => {
    if (!room || !data?.theirs) return null
    return room.me === 'w' ? { w: data.mine, h: data.theirs } : { w: data.theirs, h: data.mine }
  }, [room, data])

  let body: ReactNode
  if (phase === 'loading') body = <p className="py-24 text-center text-[15px] text-sub">불러오는 중이에요</p>
  else if (phase === 'failed')
    body = (
      <Card>
        <p className="text-[18px] font-extrabold text-ink">지금은 불러올 수 없어요</p>
        <p className="mt-1.5 text-[14px] leading-relaxed text-sub">적은 답은 그대로 있어요. 인터넷 연결을 확인해 주세요.</p>
        <button className={`${NEXT} mt-4`} onClick={() => window.location.reload()}>
          다시 불러오기
        </button>
      </Card>
    )
  else if (!room) body = <Start busy={busy} kept={kept} onStart={start} onOpen={(k) => void load(k, false)} />
  else if (invited)
    body = (
      <Welcome
        me={room.me}
        onStart={() => setInvited(false)}
        onSwitch={() => {
          const r = { id: room.id, me: other(room.me) }
          void load(r, true)
        }}
      />
    )
  else if (page === 'write')
    body = <Write me={room.me} q={q} row={answers[q]} busy={busy} onChange={setRow} onNext={() => void nextQuestion()} />
  else if (page === 'wait' || !pair)
    body = (
      <Wait
        me={room.me}
        theirStep={data?.theirStep ?? 0}
        ready={!!pair}
        onSee={() => go('see')}
        onInvite={() => void invite(room)}
        onEdit={() => {
          setQ(0)
          go('write')
        }}
      />
    )
  else if (page === 'see') body = <See {...pair} shared={shared} onAdd={editShared} onNext={() => void flush().then((ok) => ok && go('wins'))} />
  else if (page === 'wins') body = <Wins shared={shared} onChange={editShared} onNext={() => void flush().then((ok) => ok && go('goals'))} />
  else if (page === 'goals') body = <Goals shared={shared} onChange={editShared} onNext={() => void flush().then((ok) => ok && go('result'))} />
  else body = <Result {...pair} shared={shared} room={room} />

  const side =
    !room || invited || phase !== 'ready' ? null : page === 'write' ? (
      <>
        <Tag who={room.me} />
        <span className="tnum text-[13px] font-bold text-sub">
          {q + 1}/{LAST}
        </span>
      </>
    ) : page === 'wins' || page === 'goals' ? (
      <>
        <Tag who="b" />
        <span className="tnum text-[13px] font-bold text-sub">{page === 'wins' ? 1 : 2}/2</span>
      </>
    ) : null

  return (
    <div className="min-h-screen bg-bg break-keep">
      <div className="mx-auto w-full max-w-app px-4 pb-6 pt-3">
        <div className="mb-3 flex items-center gap-2">
          <button onClick={back} aria-label="뒤로" className="-ml-2 flex h-11 w-10 items-center justify-center text-ink">
            <ChevronLeft size={24} />
          </button>
          <h1 className="flex-1 text-[20px] font-extrabold text-ink">부부 연말회고</h1>
          {side}
        </div>
        {body}
        <p aria-live="polite" className="mt-2 min-h-[20px] text-center text-[13.5px] font-semibold leading-relaxed text-sub">
          {note}
        </p>
        {room && !invited && phase === 'ready' && (
          <button onClick={() => void wipe()} className="mx-auto mt-3 block px-3 py-2 text-[13px] text-sub underline underline-offset-2">
            둘의 답 모두 지우기
          </button>
        )}
        <SiteFooter />
      </div>
    </div>
  )
}

const PICK: Record<Who, string> = {
  w: 'bg-[#FFE3EC] text-[#C2305F] aria-pressed:ring-2 aria-pressed:ring-[#C2305F]',
  h: 'bg-[#E3EAFF] text-[#2F4AA8] aria-pressed:ring-2 aria-pressed:ring-[#2F4AA8]',
}

function Start({ busy, kept, onStart, onOpen }: {
  busy: boolean
  kept: KeptReview[]
  onStart: (me: Who, id: string) => void
  onOpen: (k: KeptReview) => void
}) {
  const [me, setMe] = useState<Who | null>(null)
  const [id] = useState(newId) // 다시 눌러도 같은 링크
  return (
    <div className="space-y-3">
      <Card>
        <p className="text-[23px] font-extrabold leading-snug text-ink">
          {REVIEW_YEAR}년 돌아보고
          <br />
          {PLAN_YEAR}년 계획까지 한 번에
        </p>
        <p className="mt-2 text-[14.5px] leading-relaxed text-sub">
          질문 6개에 답하면
          <br />
          그림 한 장으로 저장할 수 있어요.
        </p>
      </Card>
      {kept.map((k) => (
        <button key={k.id} onClick={() => onOpen(k)} className="flex w-full items-center rounded-card bg-card px-5 py-4 text-left text-[15px] font-extrabold text-ink shadow-card active:bg-bg">
          <span className="flex-1">보관한 {k.year}년 회고 보기</span>
          <ChevronRight size={20} className="text-cap" />
        </button>
      ))}
      <Card className="text-center">
        <p className="text-[17px] font-extrabold text-ink">나는 누구예요?</p>
        <p className="mt-1 text-[13.5px] text-sub">내 폰에는 내 답만 적어요</p>
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          {(['w', 'h'] as Who[]).map((x) => (
            <button key={x} aria-pressed={me === x} onClick={() => setMe(x)} className={`rounded-2xl py-4 text-[17px] font-extrabold ${PICK[x]}`}>
              {x === 'w' ? '아내예요' : '남편이에요'}
            </button>
          ))}
        </div>
      </Card>
      <Card>
        <ol className="space-y-3">
          {[`${me ? NAME[other(me)].to : '배우자에게'} 링크 보내기`, '각자 폰에서 질문 4개 적기', '둘 다 적으면 같이 보기'].map((t, i) => (
            <li key={t} className="flex items-center gap-2.5 text-[15px] font-bold text-ink">
              <No n={i + 1} />
              {t}
            </li>
          ))}
        </ol>
      </Card>
      <button className={NEXT} disabled={!me || busy} onClick={() => me && onStart(me, id)}>
        {me ? `${NAME[other(me)].to} 링크 보내기` : '아내인지 남편인지 골라 주세요'}
      </button>
      <p className="px-1 text-center text-[12.5px] leading-relaxed text-sub">
        링크가 있으면 누구나 답을 볼 수 있으니 배우자에게만 보내세요.
        <br />
        보관하지 않은 답은 60일 뒤에 지워져요.
      </p>
    </div>
  )
}

function Welcome({ me, onStart, onSwitch }: { me: Who; onStart: () => void; onSwitch: () => void }) {
  const from = NAME[other(me)]
  return (
    <div className="space-y-3">
      <Card>
        <Tag who={me} />
        <p className="mt-3 text-[23px] font-extrabold leading-snug text-ink">
          {from.subject} 연말회고를
          <br />
          같이 하자고 보냈어요
        </p>
        <p className="mt-2 text-[14.5px] leading-relaxed text-sub">
          질문 4개를 적으면 돼요. 둘 다 적으면
          <br />
          서로의 답을 볼 수 있어요.
        </p>
      </Card>
      <button className={NEXT} onClick={onStart}>
        적기 시작하기
      </button>
      <button onClick={onSwitch} className="block w-full py-2 text-[13.5px] text-sub underline underline-offset-2">
        저는 {me === 'h' ? '아내예요' : '남편이에요'}
      </button>
    </div>
  )
}

const No = ({ n }: { n: number }) => (
  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand text-[13px] font-extrabold">{n}</span>
)
const Bar = ({ ratio, pink }: { ratio: number; pink?: boolean }) => (
  <div className="h-2 flex-1 overflow-hidden rounded-full bg-line">
    <div className={`h-full rounded-full transition-[width] ${pink ? 'bg-[#F59AB8]' : 'bg-brand-dark'}`} style={{ width: `${ratio * 100}%` }} />
  </div>
)
const FIELD =
  'h-12 w-full min-w-0 rounded-btn bg-bg px-3.5 text-[16px] font-semibold text-ink outline-none placeholder:font-normal placeholder:text-cap focus:ring-2 focus:ring-brand'

function Write({ me, q, row, busy, onChange, onNext }: {
  me: Who
  q: number
  row: string[]
  busy: boolean
  onChange: (row: string[]) => void
  onNext: () => void
}) {
  const item = questionsFor(me)[q]
  const full = filled(row).length === row.length
  return (
    <div className="space-y-3">
      <div className="flex pb-1">
        <Bar ratio={(q + 1) / LAST} />
      </div>
      <Card>
        <h2 className="text-[21px] font-extrabold leading-snug text-ink">{item.title}</h2>
        <p className="mt-1 text-[13.5px] text-sub">{item.hint}</p>
        <div className="mt-3 space-y-2.5">
          {row.map((v, i) => (
            <input
              key={`${q}-${i}`}
              value={v}
              maxLength={MAX_LEN}
              aria-label={`${item.title} ${i + 1}`}
              placeholder="적어보세요"
              onChange={(e) => onChange(row.map((s, n) => (n === i ? e.target.value : s)))}
              className={FIELD}
            />
          ))}
        </div>
      </Card>
      <Card>
        <p className="text-[14px] font-extrabold text-ink">보기에서 고르기</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {item.picks.map((p) => {
            const on = isMatch(p, filled(row))
            return (
              <button
                key={p}
                aria-pressed={on}
                disabled={!on && full}
                onClick={() => onChange(togglePick(row, p))}
                className={`rounded-full px-3.5 py-2 text-[14px] font-bold disabled:opacity-40 ${on ? 'bg-brand' : 'bg-bg text-sub'}`}
              >
                {p}
              </button>
            )
          })}
        </div>
      </Card>
      <button className={NEXT} disabled={busy} onClick={onNext}>
        {busy ? '저장하는 중…' : q + 1 < LAST ? '다음' : '다 적었어요'}
      </button>
    </div>
  )
}

function Wait({ me, theirStep, ready, onSee, onInvite, onEdit }: {
  me: Who
  theirStep: number
  ready: boolean
  onSee: () => void
  onInvite: () => void
  onEdit: () => void
}) {
  const them = NAME[other(me)]
  return (
    <div className="space-y-3">
      <Card>
        <p className="text-[23px] font-extrabold leading-snug text-ink">
          {ready ? '둘 다 적었어요' : theirStep ? `${them.subject} 적고 있어요` : `${them.subject} 아직 시작하지 않았어요`}
        </p>
        <p className="mt-1.5 text-[14px] leading-relaxed text-sub">
          {ready ? '이제 서로의 답을 볼 수 있어요.' : `${them.subject} 다 적으면 둘의 답을 볼 수 있어요.`}
        </p>
        <div className="mt-5 space-y-3">
          {(['w', 'h'] as Who[]).map((x) => {
            const step = x === me ? LAST : theirStep
            return (
              <div key={x} className="flex items-center gap-2.5 text-[14px] font-bold text-ink">
                <Tag who={x} />
                <Bar ratio={step / LAST} pink={x === 'w'} />
                <span className="tnum">
                  {step}/{LAST}
                </span>
              </div>
            )
          })}
        </div>
      </Card>
      {ready ? (
        <button className={NEXT} onClick={onSee}>
          둘의 답 같이 보기
        </button>
      ) : (
        <button className={NEXT} onClick={onInvite}>
          {them.to} 링크 다시 보내기
        </button>
      )}
      <button onClick={onEdit} className="h-12 w-full rounded-btn bg-card text-[15px] font-bold text-ink shadow-card active:bg-line">
        내 답 고치기
      </button>
    </div>
  )
}

function See({ w, h, shared, onAdd, onNext }: {
  w: Answers
  h: Answers
  shared: Shared
  onAdd: (patch: Shared) => void
  onNext: () => void
}) {
  const titles = ['올해 제일 좋았던 순간', '서로 잘한 일', '내년에도 계속할 것', '내년엔 그만할 것']
  const stop = matchesOf(w[3], h[3])[0]
  const added = !!stop && Object.values(shared).includes(stopGoal(stop))
  const patch = stop && !added ? addGoal(shared, stopGoal(stop)) : null
  return (
    <div className="space-y-3">
      <Card>
        <p className="text-[23px] font-extrabold leading-snug text-ink">둘 다 적었어요</p>
        <p className="mt-1.5 text-[14px] text-sub">똑같이 적은 답은 파란색으로 보여요.</p>
      </Card>
      {titles.map((t, i) => {
        const match = i === 1 ? [] : matchesOf(w[i], h[i])
        return (
          <Card key={t}>
            <h2 className="text-[18px] font-extrabold text-ink">{t}</h2>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              {(['w', 'h'] as Who[]).map((x) => {
                const list = filled((x === 'w' ? w : h)[i])
                return (
                  <div key={x} className="min-w-0">
                    {i === 1 ? (
                      <p className={`inline-block rounded-full px-2.5 py-1 text-[12.5px] font-extrabold ${TAG[other(x)]}`}>
                        {NAME[other(x)].subject} 잘한 일
                      </p>
                    ) : (
                      <Tag who={x} />
                    )}
                    <ul className="mt-2.5 space-y-2">
                      {list.map((s, n) => (
                        <li key={n} className={`break-words rounded-xl px-3 py-2.5 text-[14.5px] font-bold leading-snug ${isMatch(s, match) ? 'bg-brand' : 'bg-bg text-ink'}`}>
                          {s}
                        </li>
                      ))}
                      {!list.length && <li className="px-1 py-2 text-[13.5px] text-sub">적지 않았어요</li>}
                    </ul>
                  </div>
                )
              })}
            </div>
            {i === 3 && stop && (added || patch) && (
              <div className="mt-4 rounded-2xl bg-brand/20 p-4">
                <p className="text-[15.5px] font-extrabold text-ink">둘 다 적은 답: {stop}</p>
                {added ? (
                  <p className="mt-1 text-[14px] font-semibold text-brand">{PLAN_YEAR}년 목표에 넣었어요</p>
                ) : (
                  <>
                    <p className="mt-1 text-[13.5px] text-sub">{PLAN_YEAR}년 목표에 넣을까요?</p>
                    <button onClick={() => patch && onAdd(patch)} className="mt-3 h-11 w-full rounded-xl bg-card text-[14.5px] font-extrabold text-brand active:bg-line">
                      목표에 넣기
                    </button>
                  </>
                )}
              </div>
            )}
          </Card>
        )
      })}
      <button className={NEXT} onClick={onNext}>
        다음
      </button>
    </div>
  )
}

const LIVE = '한 명이 적으면 다른 폰에도 몇 초 안에 보여요'

function Wins({ shared, onChange, onNext }: { shared: Shared; onChange: (p: Shared) => void; onNext: () => void }) {
  return (
    <div className="space-y-3">
      <Card>
        <h2 className="text-[21px] font-extrabold text-ink">올해 우리가 해낸 것</h2>
        <p className="mt-1 text-[13.5px] text-sub">둘이 얘기하면서 같이 적어요. 비워도 돼요.</p>
        <div className="mt-4 space-y-3.5">
          {WINS.map((x) => (
            <label key={x.key} className="block">
              <span className="mb-1.5 block text-[14px] font-extrabold text-brand">{x.label}</span>
              <input value={shared[x.key] ?? ''} maxLength={MAX_LEN} placeholder={x.example} onChange={(e) => onChange({ [x.key]: e.target.value })} className={FIELD} />
            </label>
          ))}
        </div>
      </Card>
      <p className="text-center text-[13px] text-sub">{LIVE}</p>
      <button className={NEXT} onClick={onNext}>
        다음
      </button>
    </div>
  )
}

function Goals({ shared, onChange, onNext }: { shared: Shared; onChange: (p: Shared) => void; onNext: () => void }) {
  return (
    <div className="space-y-3">
      <Card>
        <h2 className="text-[21px] font-extrabold text-ink">{PLAN_YEAR}년 우리 집 목표</h2>
        <p className="mt-1 text-[13.5px] leading-relaxed text-sub">제일 중요한 목표를 맨 위에 적어요. 오른쪽 버튼으로 누가 할지 골라요.</p>
        <div className="mt-4 space-y-2.5">
          {GOALS.map((i) => {
            const owner = ownerOf(shared, i)
            return (
              <div key={i} className="flex items-center gap-2">
                <input
                  value={shared[`goal${i}`] ?? ''}
                  maxLength={MAX_LEN}
                  aria-label={`목표 ${i + 1}`}
                  placeholder={i === 0 ? '예: 1,500만원 모으기' : '적어보세요'}
                  onChange={(e) => onChange({ [`goal${i}`]: e.target.value })}
                  className={FIELD}
                />
                <button
                  aria-label={`목표 ${i + 1} 누가 할지: ${OWNER[owner]}`}
                  onClick={() => onChange({ [`who${i}`]: nextOwner(owner) })}
                  className={`h-11 w-[58px] shrink-0 rounded-full text-[14px] font-extrabold ${TAG[owner]}`}
                >
                  {OWNER[owner]}
                </button>
              </div>
            )
          })}
        </div>
      </Card>
      <p className="text-center text-[13px] text-sub">{LIVE}</p>
      <button className={NEXT} onClick={onNext}>
        결과 보기
      </button>
    </div>
  )
}

function Result({ w, h, shared, room }: { w: Answers; h: Answers; shared: Shared; room: Room }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [hide, setHide] = useState(true) // 새해 목표 레포트처럼 처음부터 가려 둔다
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<'shared' | 'saved' | 'failed' | null>(null)
  const [keep, setKeep] = useState<'no' | 'kept' | 'failed'>('no')
  const result = useMemo(() => resultOf(w, h, shared, hide), [w, h, shared, hide])

  useEffect(() => {
    let on = true
    const draw = () => on && ref.current && drawYearReview(ref.current, result)
    draw()
    void document.fonts?.ready.then(draw)
    return () => {
      on = false
    }
  }, [result])

  // 로그인하고 돌아왔으면 바로 보관, 전에 보관했으면 그렇게 보여 준다
  useEffect(() => {
    let on = true
    void (async () => {
      if (!(await isSignedIn())) return
      const already = (await keptReviews()).some((k) => k.id === room.id)
      const want = readKeep() === room.id
      const ok = already || (want && (await keepReview(room)))
      if (want) writeKeep(null)
      if (on && (ok || want)) setKeep(ok ? 'kept' : 'failed')
    })().catch(() => undefined)
    return () => {
      on = false
    }
  }, [room])

  const onKeep = async () => {
    if (await isSignedIn().catch(() => false)) {
      setKeep((await keepReview(room).catch(() => false)) ? 'kept' : 'failed')
      return
    }
    writeKeep(room.id)
    try {
      localStorage.setItem(RETURN_KEY, '/year-review')
    } catch {
      /* 못 남겨도 로그인은 된다 */
    }
    rememberLogin(true)
    window.location.hash = '#/'
  }

  const save = async () => {
    setBusy(true)
    setDone(await saveYearReview(result).catch(() => 'failed' as const))
    setBusy(false)
  }

  const label = [
    `우리 부부 ${REVIEW_YEAR} 결산`,
    ...result.boxes.map((b) => `${b.title}: ${b.lines.join(', ') || '적지 않았어요'}`),
    `${PLAN_YEAR}년 목표: ${result.goals.map((g) => `${g.text}(${OWNER[g.owner]})`).join(', ') || '아직 정하지 않았어요'}`,
  ].join('. ')

  return (
    <div className="space-y-3">
      <canvas ref={ref} role="img" aria-label={label} className="block w-full rounded-card shadow-card" />
      <label className="flex items-center justify-center gap-2 py-1 text-[14px] font-semibold text-sub">
        <input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} className="h-[18px] w-[18px] accent-brand" />
        금액 가리기
      </label>
      <button className={NEXT} disabled={busy} onClick={() => void save()}>
        {busy ? '만드는 중…' : '그림으로 저장하기'}
      </button>
      {done === 'saved' && <p className="text-center text-[13.5px] text-sub">그림을 저장했어요</p>}
      {done === 'failed' && <p className="text-center text-[13.5px] text-sub">그림을 만들지 못했어요. 다시 눌러 주세요.</p>}
      {keep === 'kept' ? (
        <Card>
          <p className="text-[15px] font-extrabold text-ink">보관했어요</p>
          <p className="mt-0.5 text-[13.5px] text-sub">모아불리에 로그인하면 내년에도 볼 수 있어요.</p>
        </Card>
      ) : (
        <button onClick={() => void onKeep()} className="flex w-full items-center rounded-card bg-card px-5 py-4 text-left shadow-card active:bg-bg">
          <span className="flex-1">
            <span className="block text-[15px] font-extrabold text-ink">로그인하고 보관하기</span>
            <span className="mt-0.5 block text-[13px] text-sub">
              {keep === 'failed' ? '보관하지 못했어요. 다시 눌러 주세요.' : '내년 연말에 다시 볼 수 있어요'}
            </span>
          </span>
          <ChevronRight size={20} className="shrink-0 text-cap" />
        </button>
      )}
    </div>
  )
}
