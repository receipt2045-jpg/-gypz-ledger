import PcColumns from '../components/PcColumns'
import PcShell from '../components/PcShell'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, ChevronLeft } from 'lucide-react'
import { useLedgerStore } from '../lib/store'
import * as db from '../lib/db'
import SampleReport from '../components/SampleReport'

const PRICE = '5,000원'

/**
 * 결제 링크 — Cloudflare Pages 환경 변수 VITE_PAYMENT_URL에 넣으면 버튼이 켜진다.
 * 아직 비어 있으면 '메일로 안내드려요'로 대신한다(빈 버튼을 보여주지 않는다).
 */
const PAYMENT_URL = (import.meta.env.VITE_PAYMENT_URL as string | undefined)?.trim() || ''

/** 흔한 오타만 거른다 — 너무 빡빡하면 멀쩡한 주소가 막힌다 */
export function isEmailLike(v: string): boolean {
  const s = v.trim()
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)
}

/** 리포트에 들어가는 것 */
const CONTENTS = [
  '우리집 한 줄 진단',
  '순자산과 10년 목표까지 남은 거리',
  '모아불리 전체 가구 중 우리집 위치',
  '지금 제일 급한 것 한 가지',
  '다음 3개월에 할 일 세 가지',
  '통장 쪼개기 · 보험 · 청약 점검',
]

/** 동의를 받을 때 정확히 무엇을 보는지 — 두루뭉술하게 적지 않는다 */
const DATA_SCOPE = [
  '월별 수입 · 지출 · 저축 내역',
  '자산과 부채 목록, 순자산 변화',
  '비정기 지출 기록',
  '10년 목표 금액',
]

const STATUS_LABEL: Record<db.ReportRequest['status'], string> = {
  requested: '신청 접수됨',
  paid: '결제 확인됨',
  writing: '작성 중',
  done: '전달 완료',
  canceled: '취소됨',
}

export default function Report() {
  const navigate = useNavigate()
  const { householdId } = useLedgerStore()

  const [requests, setRequests] = useState<db.ReportRequest[] | null>(null)
  // 못 읽었는데 빈 양식을 보여 주면 이미 신청한 집이 또 신청한다 (2027-01-02)
  const [loadFailed, setLoadFailed] = useState(false)
  const [email, setEmail] = useState('')
  const [contact, setContact] = useState('')
  const [note, setNote] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = () => {
    if (!householdId) {
      setRequests([])
      return
    }
    setLoadFailed(false)
    db.fetchReportRequests(householdId)
      .then(setRequests)
      .catch(() => setLoadFailed(true))
  }
  useEffect(load, [householdId])

  // 진행 중인 신청 = 철회·취소하지 않았고 아직 못 받은 것
  const live = requests?.filter((r) => !r.revokedAt && r.status !== 'canceled') ?? []
  const active = live.find((r) => r.status !== 'done') ?? null
  // 리포트를 받은 신청 — 새로 신청할 수 있고, 가계부 열람 동의는 따로 철회한다
  const finished = live.find((r) => r.status === 'done') ?? null

  const canSubmit = !!householdId && agreed && isEmailLike(email) && !busy

  const submit = async () => {
    if (!householdId || !canSubmit) return
    setBusy(true)
    setError('')
    try {
      await db.insertReportRequest(householdId, {
        email: email.trim(),
        contact: contact.trim() || undefined,
        note: note.trim() || undefined,
      })
      setEmail('')
      setContact('')
      setNote('')
      setAgreed(false)
      load()
    } catch (err) {
      setError(err instanceof Error ? err.message : '신청에 실패했어요. 잠시 후 다시 시도해 주세요')
    }
    setBusy(false)
  }

  const revoke = async (r: db.ReportRequest) => {
    const ask =
      r.status === 'done'
        ? '가계부 열람 동의를 철회할까요?'
        : r.status === 'requested' && !r.paidAt
          ? '신청을 취소할까요? 가계부 열람 동의도 함께 철회돼요.'
          : '가계부 열람 동의를 철회할까요? 철회하면 리포트를 더 쓸 수 없어요.'
    if (!window.confirm(ask)) return
    setBusy(true)
    setError('')
    try {
      await db.revokeReportConsent(r.id)
      load()
    } catch {
      setError('철회에 실패했어요. 잠시 후 다시 시도해 주세요')
    }
    setBusy(false)
  }

  return (
    <PcShell active="/settings">
      <div className="min-h-screen bg-bg pb-16">
        <div className="mx-auto w-full max-w-app lg:max-w-[1040px] lg:px-5 lg:pt-5">
          <div className="flex items-center gap-1 px-3 pt-3">
            <button
              onClick={() => navigate(-1)}
              className="flex h-10 w-10 items-center justify-center rounded-full text-sub active:bg-line"
              aria-label="뒤로"
            >
              <ChevronLeft size={24} />
            </button>
            <h1 className="text-[18px] font-bold text-ink">우리 부부 맞춤 리포트</h1>
          </div>

          <div className="space-y-4 px-5 pt-3">
            {/* PC: 왼쪽 무엇이 들어가는지·예시, 오른쪽 신청 (2026-10-06) */}
            <PcColumns
              left={
                <>
                  <p className="text-[13.5px] leading-relaxed text-sub">
                    결영이네가 <b className="text-ink">우리집 숫자를 직접 보고</b> 써요. 자동으로
                    만드는 게 아니라 사람이 읽고 쓰는 리포트예요.
                  </p>

                  {/* 무엇이 들어가는지 */}
                  <div className="rounded-card bg-card px-5 py-4 shadow-card">
                    <div className="mb-3 flex items-baseline justify-between">
                      <h2 className="text-[15px] font-bold text-ink">리포트에 담기는 것</h2>
                      <span className="tnum text-[16px] font-extrabold text-brand">{PRICE}</span>
                    </div>
                    <ul className="space-y-2">
                      {CONTENTS.map((c) => (
                        <li
                          key={c}
                          className="flex items-start gap-2 text-[13.5px] leading-relaxed text-sub"
                        >
                          <Check size={16} className="mt-0.5 shrink-0 text-brand" />
                          {c}
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* 예시 리포트 — 신청 전에 실물을 보여준다 */}
                  <SampleReport />
                </>
              }
              right={
                <>
                  {loadFailed ? (
                    <div className="rounded-card bg-card px-5 py-5 text-center shadow-card">
                      <p className="text-[14px] font-bold text-ink">신청 내역을 못 불러왔어요</p>
                      <button
                        onClick={load}
                        className="mt-3 h-11 w-full rounded-btn bg-bg text-[13.5px] font-bold text-sub active:bg-line"
                      >
                        다시 불러오기
                      </button>
                    </div>
                  ) : requests === null ? (
                    <p className="py-6 text-center text-[13px] text-cap">
                      신청 내역을 불러오는 중이에요
                    </p>
                  ) : active ? (
                    /* 이미 신청함 — 상태와 철회 */
                    <div className="rounded-card bg-card px-5 py-4 shadow-card">
                      <h2 className="text-[15px] font-bold text-ink">신청하셨어요</h2>
                      <p className="mt-1.5 text-[13.5px] text-sub">
                        상태: <b className="text-ink">{STATUS_LABEL[active.status]}</b>
                      </p>
                      <p className="mt-1 text-[12.5px] text-cap">
                        받으실 곳: {active.email} · 동의{' '}
                        {new Date(active.consentAt).toLocaleDateString('ko-KR')}
                      </p>

                      {/* 결제 — 링크가 준비되면 버튼이 켜진다 */}
                      {!active.paidAt &&
                        (PAYMENT_URL ? (
                          <a
                            href={PAYMENT_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-3 flex h-12 w-full items-center justify-center rounded-btn bg-brand text-[15px] font-bold text-white shadow-cta active:bg-brand-dark"
                          >
                            {PRICE} 결제하기
                          </a>
                        ) : (
                          <p className="mt-3 rounded-btn bg-bg px-3.5 py-3 text-[12.5px] leading-relaxed text-sub">
                            결제 방법은 메일로 안내해 드릴게요.
                          </p>
                        ))}

                      <button
                        onClick={() => revoke(active)}
                        disabled={busy}
                        className="mt-3 h-11 w-full rounded-btn bg-bg text-[13.5px] font-bold text-sub active:bg-line disabled:opacity-50"
                      >
                        {active.status === 'requested' && !active.paidAt
                          ? '신청 취소하고 열람 동의 철회하기'
                          : '열람 동의 철회하기'}
                      </button>
                      <p className="mt-2 text-[12px] leading-relaxed text-cap">
                        철회하시면 저희는 더 이상 가계부를 열어보지 않아요.
                      </p>
                      {error && <p className="mt-2 text-[13px] font-bold text-danger">{error}</p>}
                    </div>
                  ) : (
                    <>
                      {finished && (
                        <div className="rounded-card bg-card px-5 py-4 shadow-card">
                          <h2 className="text-[15px] font-bold text-ink">
                            지난 리포트는 전달했어요
                          </h2>
                          <p className="mt-1 text-[12.5px] text-cap">받으신 곳: {finished.email}</p>
                          <button
                            onClick={() => revoke(finished)}
                            disabled={busy}
                            className="mt-3 h-11 w-full rounded-btn bg-bg text-[13.5px] font-bold text-sub active:bg-line disabled:opacity-50"
                          >
                            열람 동의 철회하기
                          </button>
                        </div>
                      )}

                      {/* 데이터 열람 동의 */}
                      <div className="rounded-card bg-card px-5 py-4 shadow-card">
                        <h2 className="text-[15px] font-bold text-ink">데이터 공유 동의</h2>
                        <p className="mt-1.5 text-[13px] leading-relaxed text-sub">
                          리포트를 쓰려면 결영이네가 우리집 가계부를 열어봐야 해요. 보는 건
                          이것뿐이에요.
                        </p>
                        <ul className="mt-2.5 space-y-1.5">
                          {DATA_SCOPE.map((d) => (
                            <li key={d} className="flex items-start gap-2 text-[13px] text-sub">
                              <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                              {d}
                            </li>
                          ))}
                        </ul>
                        <p className="mt-2.5 text-[12px] leading-relaxed text-cap">
                          매일 남기신 <b className="font-semibold">소비 기록은 보지 않아요.</b>{' '}
                          리포트를 드린 뒤에는 열람하지 않고, 언제든 이 화면에서 철회하실 수 있어요.
                        </p>

                        <button
                          onClick={() => setAgreed((v) => !v)}
                          className={`mt-3 flex w-full items-center gap-2.5 rounded-btn border px-3.5 py-3 text-left transition-colors ${
                            agreed ? 'border-brand bg-brand/5' : 'border-line bg-white'
                          }`}
                        >
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                              agreed ? 'border-brand bg-brand text-white' : 'border-line bg-white'
                            }`}
                          >
                            {agreed && <Check size={13} strokeWidth={3} />}
                          </span>
                          <span className="text-[13.5px] font-semibold text-ink">
                            위 내용에 동의하고 가계부 열람을 허용합니다
                          </span>
                        </button>
                      </div>

                      {/* 연락처 */}
                      <div className="rounded-card bg-card px-5 py-4 shadow-card">
                        <h2 className="text-[15px] font-bold text-ink">어디로 보내드릴까요?</h2>
                        <p className="mt-1 text-[12.5px] text-cap">리포트는 메일로 보내드려요.</p>
                        <input
                          type="email"
                          inputMode="email"
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="이메일 주소"
                          className={`mt-2.5 w-full rounded-btn border bg-white px-3.5 py-3 text-[14px] text-ink outline-none placeholder:text-cap ${
                            email && !isEmailLike(email)
                              ? 'border-danger'
                              : 'border-line focus:border-brand'
                          }`}
                        />
                        {email && !isEmailLike(email) && (
                          <p className="mt-1 text-[12px] font-medium text-danger">
                            이메일 주소를 다시 확인해 주세요
                          </p>
                        )}
                        <input
                          type="text"
                          value={contact}
                          onChange={(e) => setContact(e.target.value)}
                          placeholder="카톡 닉네임 (선택)"
                          className="mt-2 w-full rounded-btn border border-line bg-white px-3.5 py-3 text-[14px] text-ink outline-none focus:border-brand placeholder:text-cap"
                        />
                        <textarea
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          rows={3}
                          placeholder="특히 궁금한 점이 있으면 적어주세요 (선택)"
                          className="mt-2 w-full resize-none rounded-btn border border-line bg-white px-3.5 py-3 text-[14px] text-ink outline-none focus:border-brand placeholder:text-cap"
                        />
                      </div>

                      {error && <p className="px-1 text-[13px] font-bold text-danger">{error}</p>}

                      <button
                        onClick={submit}
                        disabled={!canSubmit}
                        className="h-14 w-full rounded-btn bg-brand text-[16px] font-bold text-white shadow-cta active:bg-brand-dark disabled:opacity-40"
                      >
                        {busy ? '보내는 중…' : '신청하기'}
                      </button>
                      <p className="px-1 text-[12px] leading-relaxed text-cap">
                        {PAYMENT_URL
                          ? '신청하신 뒤 결제하시면 순서대로 작성해 드려요.'
                          : '신청하시면 결영이네가 메일로 연락드려요. 결제는 그때 안내해 드려요.'}
                      </p>
                    </>
                  )}
                </>
              }
            />
          </div>
        </div>
      </div>
    </PcShell>
  )
}
