import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, FileSpreadsheet, NotebookPen, Upload, X } from 'lucide-react'
import AmountInput from '../components/AmountInput'
import Card from '../components/Card'
import YearReport, { CatBars } from '../components/YearReport'
import {
  findColumns, LockedFileError, mergeFiles, readCardTable, rowsToTxs,
  type CardColumns, type CardTx,
} from '../lib/cardFile'
import { resolveLedger } from '../lib/carryover'
import * as db from '../lib/db'
import { abbreviateKRW, currentYm, formatMonthKorean, formatYmKorean } from '../lib/format'
import { askShops } from '../lib/merchantClassify'
import { useLedgerStore } from '../lib/store'
import {
  applyCuts, cellsFromRecords, cellsFromTxs, classifyShop, cutsForBudget, cutTotal, goalMonth, ledgerAverages, peakMonths,
  plannedOf, recurringShops, reviewOf, safeToAsk, savingPct, shopKey, shopsOf, suggestCuts, tenOff,
  type SpendCat, type SpendCell,
} from '../lib/yearGoal'
import type { YearGoal as Goal, YearGoalCut } from '../types'

type Member = CardTx['member']
interface FileRow {
  id: number
  name: string
  rows: string[][]
  cols: CardColumns | null
  member: Member
}
type Step = 'source' | 'files' | 'shops' | 'review' | 'goal' | 'report'

const NEXT = 'h-[52px] w-full rounded-btn bg-brand text-[15.5px] font-bold text-white active:opacity-90 disabled:opacity-50'
const enc = (c: SpendCat | null | undefined) => (c ? `${c.kind}:${c.category}` : '')
const dec = (v: string): SpendCat => {
  const at = v.indexOf(':')
  return { kind: v.slice(0, at) as SpendCat['kind'], category: v.slice(at + 1) }
}

/**
 * 1년 돌아보고 새해 목표 세우기 (2026-12-24).
 * 카드 파일이나 적어 둔 소비 기록 중 하나로 돌아본다 — 둘을 섞으면 같은 결제를 두 번 센다.
 * 소비 기록·지난 정산은 바꾸지 않는다. 마지막에 확인한 것만 새해 예산과 로드맵에 넣는다.
 */
export default function YearGoal() {
  const navigate = useNavigate()
  const store = useLedgerStore()
  const { profile, categories, aliases, ledgers } = store
  const ym = goalMonth()
  const year = Number(ym.slice(0, 4))
  const saved = profile.yearGoals?.[year]

  const [step, setStep] = useState<Step>(saved ? 'report' : 'source')
  const [source, setSource] = useState<Goal['source']>('card')
  const [files, setFiles] = useState<FileRow[]>([])
  const [dropUnsure, setDropUnsure] = useState<boolean | null>(null)
  const [picks, setPicks] = useState<Record<string, SpendCat | null>>({})
  const [records, setRecords] = useState<SpendCell[]>([])
  const [cuts, setCuts] = useState<YearGoalCut[]>([])
  const [income, setIncome] = useState(0)
  const [saving, setSaving] = useState(0)
  const [toBudget, setToBudget] = useState(true)
  const [toRoadmap, setToRoadmap] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [showAll, setShowAll] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const nextId = useRef(1)

  const go = (s: Step) => {
    setError('')
    setStep(s)
    window.scrollTo?.(0, 0)
  }

  const nowDone = !!ledgers.find((l) => l.ym === currentYm())?.closed

  // ── 자료 모으기 ──
  const reads = useMemo(
    () => files.map((f) => (f.cols ? rowsToTxs(f.rows, f.cols, f.member) : null)),
    [files],
  )
  const merged = useMemo(
    () => mergeFiles(reads.map((r) => r?.txs ?? []), dropUnsure === true),
    [reads, dropUnsure],
  )
  const shops = useMemo(() => shopsOf(merged.txs), [merged])
  const cells = useMemo(
    () => (source === 'card' ? cellsFromTxs(merged.txs, picks) : records),
    [source, merged, picks, records],
  )
  const review = useMemo(() => reviewOf(cells, nowDone), [cells, nowDone])
  const recurring = useMemo(
    () => (source === 'card' ? recurringShops(merged.txs) : []),
    [source, merged],
  )

  const addFiles = async (list: FileList) => {
    setError('')
    const bad: string[] = []
    const added: FileRow[] = []
    for (const file of [...list]) {
      try {
        const rows = readCardTable(new Uint8Array(await file.arrayBuffer()))
        if (rows.length < 2) throw new Error('empty')
        added.push({
          id: nextId.current++,
          name: file.name,
          rows,
          cols: findColumns(rows),
          member: file.name.includes(profile.member1Name)
            ? 1
            : file.name.includes(profile.member2Name)
              ? 2
              : (store.memberNo ?? 1),
        })
      } catch (err) {
        bad.push(
          err instanceof LockedFileError
            ? `${file.name}: 비밀번호가 있거나 옛날 엑셀이에요. 엑셀에서 비밀번호 없는 .xlsx로 다시 저장해 주세요.`
            : `${file.name}: 표를 읽지 못했어요. .xlsx나 CSV로 받아 주세요.`,
        )
      }
    }
    setFiles((f) => [...f, ...added])
    setError(bad.join('\n'))
  }
  const patchFile = (id: number, patch: Partial<FileRow>) =>
    setFiles((l) => l.map((f) => (f.id === id ? { ...f, ...patch } : f)))

  const classify = async () => {
    if (files.some((f) => !f.cols)) return setError('날짜·가게·금액 칸을 먼저 골라 주세요')
    if (!merged.txs.length) return setError('파일에서 결제 내역을 찾지 못했어요')
    if (merged.unsure && dropUnsure === null) return setError('겹친 결제를 어떻게 셀지 골라 주세요')
    setBusy('가게를 분류하고 있어요…')
    const next: Record<string, SpendCat | null> = {}
    for (const s of shops) next[s.key] = picks[s.key] ?? classifyShop(s.name, categories, aliases)
    const ask = shops.filter((s) => !next[s.key] && s.total > 0 && safeToAsk(s.name))
    setNote('')
    if (ask.length && store.householdId) {
      try {
        const got = await askShops(ask.map((s) => s.name), categories)
        for (const s of ask) next[s.key] = got[s.name] ?? null
      } catch {
        setNote('지금은 AI 분류를 쓸 수 없어요. 금액이 큰 가게부터 직접 골라 주세요.')
      }
    }
    setPicks(next)
    setBusy('')
    go('shops')
  }

  const loadRecords = async () => {
    setBusy('소비 기록을 모으고 있어요…')
    setError('')
    try {
      const all = store.householdId
        ? await db.fetchAllConfessions(store.householdId)
        : store.confessions
      const got = cellsFromRecords(ledgers, all)
      if (!reviewOf(got).months.length) {
        setError('아직 적어 둔 지출이 없어요. 카드 파일로 해 보세요.')
        return
      }
      setSource('record')
      setRecords(got)
      go('review')
    } catch {
      setError('소비 기록을 읽지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.')
    } finally {
      setBusy('')
    }
  }

  const pickShop = (key: string, cat: SpendCat) => {
    setPicks((p) => ({ ...p, [key]: cat }))
    store.learnAliases({ [key]: cat.category })
  }

  const startGoal = () => {
    const avg = ledgerAverages(ledgers, review.months.map((m) => m.ym))
    setCuts(suggestCuts(review.cats))
    setIncome((v) => v || avg.income)
    setSaving((v) => v || avg.saving)
    go('goal')
  }

  // ── 저장 ──
  const monthly = saving + cutTotal(cuts)
  const real = cuts.filter((c) => c.to < c.from)
  const target = resolveLedger(ledgers, ym)
  const finish = async () => {
    if (busy) return
    if (income <= 0) return setError('한 달 수입을 넣어 주세요')
    if (saving > income) return setError('저축·투자가 수입보다 많아요. 금액을 확인해 주세요')
    setBusy('저장하고 있어요…')
    if (toBudget && real.length) {
      let base = target
      if (store.householdId) {
        try {
          // 배우자가 그사이 고친 예산 위에 얹는다
          base = (await db.fetchLedger(store.householdId, ym)) ?? target
        } catch {
          setBusy('')
          return setError('예산을 읽지 못해 저장하지 않았어요. 인터넷 연결을 확인하고 다시 눌러 주세요.')
        }
      }
      store.saveLedger(applyCuts(base, cutsForBudget(base, real), store.memberNo ?? 1))
    }
    const goal: Goal = {
      year, source, months: review.months, cats: review.cats, income, saving, cuts: real,
    }
    store.updateProfile({
      yearGoals: { ...profile.yearGoals, [year]: goal },
      ...(toRoadmap && monthly > 0
        ? { roadmap: { ...(profile.roadmap ?? { events: [] }), monthlySaving: monthly } }
        : {}),
    })
    setBusy('')
    go('report')
  }

  const remove = () => {
    if (!window.confirm('이 레포트를 지울까요? 이미 넣은 예산과 로드맵은 그대로 남아요.')) return
    const rest = { ...profile.yearGoals }
    delete rest[year]
    store.updateProfile({ yearGoals: rest })
    go('source')
  }

  const back: Record<Step, () => void> = {
    source: () => navigate('/'),
    files: () => go('source'),
    shops: () => go('files'),
    review: () => go(source === 'card' ? 'shops' : 'source'),
    goal: () => go('review'),
    report: () => navigate('/'),
  }
  const title: Record<Step, string> = {
    source: '1년을 무엇으로 돌아볼까요?',
    files: '1년 카드 내역을 올려주세요',
    shops: '이 가게는 어디에 넣을까요?',
    review: `한 달 평균 ${abbreviateKRW(review.average)} 썼어요`,
    goal: `${year}년엔 얼마나 줄여볼까요?`,
    report: '우리집 저축 레포트',
  }

  const unknown = shops.filter((s) => !picks[s.key] && s.total > 0)
  const [asked, setAsked] = useState<string[]>([])
  // 고른 가게가 바로 사라지면 잘못 눌렀을 때 못 고친다 — 이 화면에서 고른 건 남겨 둔다
  const listed = showAll ? shops : shops.filter((s) => (!picks[s.key] && s.total > 0) || asked.includes(s.key))
  const peaks = peakMonths(review)
  const maxMonth = Math.max(1, ...review.months.map((m) => m.total))
  const options = (
    <>
      {(['variable', 'fixed'] as const).map((k) => (
        <optgroup key={k} label={k === 'variable' ? '변동지출' : '고정지출'}>
          {categories[k].map((c) => (
            <option key={c} value={`${k}:${c}`}>
              {c}
            </option>
          ))}
        </optgroup>
      ))}
    </>
  )

  return (
    // PC(가로 1024px 이상): 레포트는 두 칸이라 넓게, 나머지 단계는 한 줄로 읽기 좋은 너비 (2026-12-27)
    <div
      className={`mx-auto min-h-screen max-w-app space-y-4 bg-bg px-4 pb-16 pt-3 lg:px-10 lg:pt-8 ${step === 'report' ? 'lg:max-w-[1040px]' : 'lg:max-w-[720px]'}`}
    >
      <div className="flex items-center gap-1">
        <button onClick={back[step]} aria-label="뒤로" className="-ml-2 flex h-10 w-10 items-center justify-center text-ink">
          <ChevronLeft size={24} />
        </button>
        <h1 className="text-[20px] font-extrabold text-ink">{title[step]}</h1>
      </div>

      {step === 'source' && (
        <>
          <Choice
            icon={<NotebookPen size={22} />}
            title="모아불리에 적어둔 기록"
            text="그동안 적은 소비 기록과 정산을 바로 모아요. 올릴 파일이 없어도 돼요."
            disabled={!!busy}
            onClick={loadRecords}
          />
          <Choice
            icon={<FileSpreadsheet size={22} />}
            title="카드 내역 파일"
            text="카드사에서 받은 1년 이용내역을 올려요. 부부 카드를 같이 올려도 돼요."
            disabled={!!busy}
            onClick={() => (setSource('card'), go('files'))}
          />
          <p className="px-1 text-[13px] leading-relaxed text-sub">
            같은 결제를 두 번 세지 않게 하나만 골라요. 적어둔 소비 기록과 정산은 바뀌지 않아요.
          </p>
        </>
      )}

      {step === 'files' && (
        <>
          <input
            ref={fileRef}
            type="file"
            multiple
            accept=".xlsx,.xls,.csv,.txt,.tsv,.html"
            aria-label="카드 내역 파일 고르기"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) void addFiles(e.target.files).then(() => fileRef.current && (fileRef.current.value = ''))
            }}
          />
          <button
            onClick={() => fileRef.current?.click()}
            className="flex w-full flex-col items-center gap-1.5 rounded-card border-2 border-dashed border-cap/50 bg-card py-6 text-ink active:bg-line"
          >
            <Upload size={22} className="text-brand-dark" />
            <span className="text-[15px] font-bold">파일 고르기</span>
            <span className="text-[13px] text-sub">엑셀(.xlsx)이나 CSV, 여러 개도 돼요</span>
          </button>
          {files.map((f, i) => (
            <Card key={f.id}>
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 break-all text-[15px] font-bold text-ink">{f.name}</p>
                <button aria-label={`${f.name} 빼기`} onClick={() => setFiles((l) => l.filter((x) => x.id !== f.id))} className="text-sub">
                  <X size={20} />
                </button>
              </div>
              {f.cols ? (
                <FileInfo read={reads[i]!} />
              ) : (
                <ColumnPicker rows={f.rows} onPick={(cols) => patchFile(f.id, { cols })} />
              )}
              <div className="mt-3 flex gap-2" role="group" aria-label="누구 카드인가요">
                {([[1, profile.member1Name], [2, profile.member2Name], ['j', '공동']] as const).map(([m, label]) => (
                  <button
                    key={m}
                    aria-pressed={f.member === m}
                    onClick={() => patchFile(f.id, { member: m })}
                    className={`rounded-full px-3.5 py-1.5 text-[13px] font-bold ${f.member === m ? 'bg-brand text-white' : 'bg-bg text-sub'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </Card>
          ))}
          {merged.dup > 0 && <p className="px-1 text-[13px] text-sub">두 파일에 겹친 {merged.dup}건은 한 번만 셌어요.</p>}
          {merged.unsure > 0 && (
            <Card>
              <p className="text-[14px] font-bold text-ink">
                날짜·가게·금액이 같은 결제가 두 파일에 {merged.unsure}건 있어요
              </p>
              <div className="mt-3 flex gap-2">
                {([[true, '같은 결제예요'], [false, '따로 쓴 거예요']] as const).map(([v, label]) => (
                  <button
                    key={label}
                    aria-pressed={dropUnsure === v}
                    onClick={() => setDropUnsure(v)}
                    className={`flex-1 rounded-btn py-2.5 text-[13.5px] font-bold ${dropUnsure === v ? 'bg-brand text-white' : 'bg-bg text-sub'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </Card>
          )}
          <p className="px-1 text-[13px] leading-relaxed text-sub">
            파일은 이 기기에서만 읽고 저장하지 않아요. 처음 보는 가게는 이름만 AI에 보내 분류해요.
          </p>
          {files.length > 0 && (
            <button className={NEXT} disabled={!!busy} onClick={classify}>
              {merged.txs.length.toLocaleString('ko-KR')}건 분류하기
            </button>
          )}
        </>
      )}

      {step === 'shops' && (
        <>
          <p className="px-1 text-[13.5px] leading-relaxed text-sub">
            {shops.length}곳 중 {shops.length - unknown.length}곳을 분류했어요. 고른 가게는 다음에도 기억해요.
          </p>
          {note && <p className="px-1 text-[13.5px] font-semibold text-sub">{note}</p>}
          {listed.slice(0, showAll ? 100 : 30).map((s) => (
            <Card key={s.key}>
              <div className="flex justify-between gap-3 text-[15px] font-bold text-ink">
                <span className="min-w-0 break-all">{s.name}</span>
                <span className="tnum shrink-0">{abbreviateKRW(s.total)}</span>
              </div>
              <p className="mt-0.5 text-[13px] text-sub">{s.count}번 결제</p>
              <select
                aria-label={`${s.name} 분류`}
                value={enc(picks[s.key])}
                onChange={(e) => {
                  setAsked((a) => (a.includes(s.key) ? a : [...a, s.key]))
                  pickShop(s.key, dec(e.target.value))
                }}
                className="mt-3 h-11 w-full rounded-btn border border-line bg-bg px-3 text-[14.5px] font-semibold text-ink"
              >
                <option value="" disabled>
                  분류 고르기
                </option>
                {options}
              </select>
            </Card>
          ))}
          <button onClick={() => setShowAll((v) => !v)} className="w-full py-2 text-[14px] font-bold text-brand-dark">
            {showAll ? '못 고른 가게만 보기' : '이미 분류한 가게도 확인하기'}
          </button>
          <button className={NEXT} onClick={() => go('review')}>
            {unknown.length ? `${unknown.length}곳은 기타로 두고 돌아보기` : '1년 돌아보기'}
          </button>
        </>
      )}

      {step === 'review' && (
        <>
          <p className="px-1 text-[13.5px] text-sub">
            {formatYmKorean(review.months[0].ym)} ~ {formatYmKorean(review.months[review.months.length - 1].ym)},{' '}
            {review.months.length}개월 기준
            {!nowDone && review.months[review.months.length - 1].ym < currentYm() && '. 이번 달은 아직 안 끝나서 뺐어요'}
          </p>
          <Card>
            <p className="text-[15px] font-bold text-ink">많이 쓴 분류</p>
            <CatBars cats={review.cats} />
          </Card>
          <Card>
            <p className="text-[15px] font-bold text-ink">
              {peaks.length ? `${peaks.map(formatMonthKorean).join('과 ')}에 유독 많이 썼어요` : '달마다 비슷하게 썼어요'}
            </p>
            <div
              role="img"
              aria-label={review.months.map((m) => `${formatMonthKorean(m.ym)} ${abbreviateKRW(m.total)}`).join(', ')}
              className="mt-4 flex items-end gap-1.5"
            >
              {review.months.map((m) => (
                <div key={m.ym} className="flex-1 text-center">
                  <div
                    className={`mx-auto max-w-[28px] rounded-t-md ${peaks.includes(m.ym) ? 'bg-brand-dark' : 'bg-brand/25'}`}
                    style={{ height: Math.max(4, (Math.max(0, m.total) / maxMonth) * 96) }}
                  />
                  <span className="tnum text-[11px] text-sub">{Number(m.ym.slice(5))}</span>
                </div>
              ))}
            </div>
          </Card>
          {recurring.length > 0 && (
            <Card>
              <p className="flex justify-between text-[15px] font-bold text-ink">
                <span>매달 나가는 돈 {recurring.length}건</span>
                <span className="tnum">{abbreviateKRW(recurring.reduce((s, r) => s + r.amount, 0))}</span>
              </p>
              {recurring.slice(0, 6).map((r) => (
                <p key={shopKey(r.name)} className="mt-2 flex justify-between gap-3 text-[13.5px] text-sub">
                  <span className="min-w-0 truncate">{r.name}</span>
                  <span className="tnum">{abbreviateKRW(r.amount)}</span>
                </p>
              ))}
            </Card>
          )}
          {source === 'card' && (
            <Card>
              <p className="text-[15px] font-bold text-ink">많이 쓴 가게</p>
              {shops.slice(0, 5).map((s) => (
                <p key={s.key} className="mt-2 flex justify-between gap-3 text-[13.5px] text-sub">
                  <span className="min-w-0 truncate">{s.name}</span>
                  <span className="tnum">{abbreviateKRW(s.total)}</span>
                </p>
              ))}
            </Card>
          )}
          {source === 'card' && (
            <p className="px-1 text-[13px] text-sub">현금과 계좌이체로 쓴 돈은 빠져 있어요.</p>
          )}
          <button className={NEXT} onClick={startGoal}>
            새해 목표 정하기
          </button>
        </>
      )}

      {step === 'goal' && (
        <>
          <Card>
            <p className="text-[15px] font-bold text-ink">지난 1년, 한 달 평균</p>
            <p className="mt-1 text-[13px] text-sub">가계부에 있으면 채워 뒀어요. 다르면 고쳐 주세요.</p>
            <p className="mb-1.5 mt-3 text-[13.5px] font-semibold text-sub">부부 수입</p>
            <AmountInput man value={income} onChange={setIncome} ariaLabel="한 달 부부 수입" />
            <p className="mb-1.5 mt-3 text-[13.5px] font-semibold text-sub">저축과 투자</p>
            <AmountInput man value={saving} onChange={setSaving} ariaLabel="한 달 저축과 투자" />
          </Card>
          <Card>
            <p className="text-[15px] font-bold text-ink">줄여볼 분류</p>
            {cuts.map((c, i) => (
              <div key={c.category} className="mt-4">
                <div className="flex items-center justify-between text-[14px]">
                  <label htmlFor={`cut-${i}`} className="font-bold text-ink">
                    {c.category}
                  </label>
                  <span className="tnum text-sub">
                    {abbreviateKRW(c.from)} → <b className="text-brand-dark">{abbreviateKRW(c.to)}</b>
                    <button aria-label={`${c.category} 빼기`} className="ml-2 align-middle" onClick={() => setCuts((l) => l.filter((_, j) => j !== i))}>
                      <X size={16} />
                    </button>
                  </span>
                </div>
                <input
                  id={`cut-${i}`}
                  type="range"
                  min={0}
                  max={Math.floor(c.from / 10_000)}
                  value={Math.round(c.to / 10_000)}
                  aria-valuetext={abbreviateKRW(c.to)}
                  onChange={(e) =>
                    setCuts((l) => l.map((x, j) => (j === i ? { ...x, to: Number(e.target.value) * 10_000 } : x)))
                  }
                  className="mt-2 w-full accent-brand"
                />
              </div>
            ))}
            <select
              aria-label="줄일 분류 더하기"
              value=""
              onChange={(e) => {
                const c = review.cats.find((x) => x.kind === 'variable' && x.category === e.target.value)
                if (c) setCuts((l) => [...l, { category: c.category, from: c.average, to: tenOff(c.average) }])
              }}
              className="mt-4 h-11 w-full rounded-btn border border-line bg-bg px-3 text-[14px] font-semibold text-sub"
            >
              <option value="">분류 더하기</option>
              {review.cats
                .filter((c) => c.kind === 'variable' && c.average >= 10_000 && !cuts.some((x) => x.category === c.category))
                .map((c) => (
                  <option key={c.category}>{c.category}</option>
                ))}
            </select>
          </Card>
          <div aria-live="polite" className="rounded-card bg-brand/10 p-5">
            <p className="text-[13.5px] font-semibold text-sub">1년에 더 모을 수 있는 돈</p>
            <p className="tnum mt-0.5 text-[28px] font-extrabold text-brand-dark">{abbreviateKRW(cutTotal(cuts) * 12)}</p>
            {income > 0 && (
              <p className="tnum mt-1 text-[14px] font-semibold text-ink">
                저축률 {savingPct(income, saving)}% → {savingPct(income, monthly)}%
              </p>
            )}
          </div>
          <Card>
            <p className="text-[15px] font-bold text-ink">목표를 어디에 넣을까요?</p>
            {real.length > 0 && (
              <Check on={toBudget} set={setToBudget} label={`${formatMonthKorean(ym)} 예산`}>
                {real.map((c) => (
                  <span key={c.category} className="tnum block">
                    {c.category} {abbreviateKRW(plannedOf(target, c.category))}
                    {cutsForBudget(target, [c]).length ? ` → ${abbreviateKRW(c.to)}` : ', 이미 더 낮아서 그대로 둬요'}
                  </span>
                ))}
              </Check>
            )}
            <Check on={toRoadmap} set={setToRoadmap} label="자산 로드맵의 한 달 저축">
              <span className="tnum">
                {profile.roadmap?.monthlySaving ? `${abbreviateKRW(profile.roadmap.monthlySaving)} → ` : ''}
                {abbreviateKRW(monthly)}
              </span>
            </Check>
          </Card>
          <button className={NEXT} disabled={!!busy} onClick={finish}>
            우리집 레포트 받기
          </button>
        </>
      )}

      {step === 'report' && saved && (
        <YearReport goal={saved}>
          <div className="flex justify-center gap-6 pt-1 text-[14px] font-bold">
            <button onClick={() => go('source')} className="text-brand-dark">다시 만들기</button>
            <button onClick={remove} className="text-sub">레포트 지우기</button>
          </div>
        </YearReport>
      )}

      {busy && <p role="status" className="text-center text-[14px] font-semibold text-sub">{busy}</p>}
      {error && <p role="alert" className="whitespace-pre-line px-1 text-[14px] font-semibold text-danger">{error}</p>}
    </div>
  )
}

function Choice({ icon, title, text, onClick, disabled }: { icon: React.ReactNode; title: string; text: string; onClick: () => void; disabled: boolean }) {
  return (
    <button onClick={onClick} disabled={disabled} className="flex w-full items-start gap-3 rounded-card bg-card p-5 text-left shadow-card active:bg-line disabled:opacity-60">
      <span className="mt-0.5 text-brand-dark">{icon}</span>
      <span>
        <span className="block text-[16px] font-bold text-ink">{title}</span>
        <span className="mt-1 block text-[13.5px] leading-relaxed text-sub">{text}</span>
      </span>
    </button>
  )
}

function Check({ on, set, label, children }: { on: boolean; set: (v: boolean) => void; label: string; children: React.ReactNode }) {
  return (
    <label className="mt-3 flex items-start gap-2.5 text-[14px]">
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="mt-0.5 h-[18px] w-[18px] accent-brand" />
      <span>
        <span className="block font-bold text-ink">{label}</span>
        <span className="text-[13px] text-sub">{children}</span>
      </span>
    </label>
  )
}

function FileInfo({ read }: { read: ReturnType<typeof rowsToTxs> }) {
  const days = read.txs.map((t) => t.date).sort()
  return (
    <p className="mt-1 text-[13px] leading-relaxed text-sub">
      {days.length
        ? `${days.length.toLocaleString('ko-KR')}건, ${days[0]} ~ ${days[days.length - 1]}`
        : '결제 내역을 찾지 못했어요'}
      {read.cancelled > 0 && ` · 취소 ${read.cancelled}건 뺐어요`}
      {read.unread > 0 && ` · 원화 금액이 없는 ${read.unread}건은 못 읽었어요`}
    </p>
  )
}

/** 칸 이름을 못 알아본 파일 — 표 앞부분을 보여 주고 직접 고르게 한다 */
function ColumnPicker({ rows, onPick }: { rows: string[][]; onPick: (c: CardColumns) => void }) {
  const [v, setV] = useState({ date: -1, merchant: -1, amount: -1 })
  const width = Math.min(20, Math.max(...rows.slice(0, 40).map((r) => r.length)))
  const sample = rows.filter((r) => r.filter(Boolean).length >= 3).slice(0, 4)
  const ready = v.date >= 0 && v.merchant >= 0 && v.amount >= 0
  return (
    <div className="mt-2">
      <p className="text-[13.5px] font-semibold text-sub">어느 칸인지 골라 주세요</p>
      <div className="mt-2 overflow-x-auto">
        <table className="text-[12px] text-sub">
          <tbody>
            <tr>{Array.from({ length: width }, (_, i) => <th key={i} className="px-2 py-1 text-left">{i + 1}번</th>)}</tr>
            {sample.map((r, i) => (
              <tr key={i}>{Array.from({ length: width }, (_, j) => <td key={j} className="max-w-[120px] truncate px-2 py-1">{r[j] ?? ''}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {([['date', '날짜'], ['merchant', '가게'], ['amount', '금액']] as const).map(([k, label]) => (
          <select
            key={k}
            aria-label={`${label} 칸`}
            value={v[k]}
            onChange={(e) => setV({ ...v, [k]: Number(e.target.value) })}
            className="h-10 rounded-btn border border-line bg-bg px-2 text-[13px] text-ink"
          >
            <option value={-1}>{label}</option>
            {Array.from({ length: width }, (_, i) => <option key={i} value={i}>{i + 1}번</option>)}
          </select>
        ))}
      </div>
      <button
        disabled={!ready}
        onClick={() => onPick({ header: -1, ...v, time: -1, status: -1, approval: -1, cancelAmount: -1 })}
        className="mt-2 w-full rounded-btn bg-ink py-2.5 text-[13.5px] font-bold text-white disabled:opacity-40"
      >
        이 칸으로 읽기
      </button>
    </div>
  )
}
