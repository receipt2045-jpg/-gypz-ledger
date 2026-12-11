import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, RefreshCw } from 'lucide-react'
import Card from '../components/Card'
import { fetchStartFunnel, type FunnelWeek } from '../lib/startEvents'

/** 가입한 뒤 단계 — 가입한 사람 중 몇 %가 여기까지 왔나 */
const AFTER_SIGNUP: { key: keyof FunnelWeek; label: string }[] = [
  { key: 'signed_up', label: '가입' },
  { key: 'made_household', label: '가계부 만들기' },
  { key: 'first_record', label: '첫 소비 기록' },
  { key: 'first_budget', label: '첫 예산' },
  { key: 'first_asset', label: '첫 자산' },
  { key: 'back_after_week', label: '일주일 뒤에도 기록' },
]

/** 로그인 전 단계 — 기기 수 */
const BEFORE_LOGIN: { key: keyof FunnelWeek; label: string }[] = [
  { key: 'previews', label: '예시 가계부 봄' },
  { key: 'guest_starts', label: '로그인 없이 쓰기 시작' },
  { key: 'guest_records', label: '로그인 없이 첫 기록' },
  { key: 'guest_login_clicks', label: '거기서 로그인 누름' },
]

const sum = (rows: FunnelWeek[], key: keyof FunnelWeek) =>
  rows.reduce((n, r) => n + Number(r[key] ?? 0), 0)

const pct = (n: number, of: number) => (of > 0 ? Math.round((n / of) * 100) : 0)

/**
 * 운영자 전용 — 처음 쓰는 사람이 어디서 그만두나 (2026-12-12, supabase/start-funnel.sql).
 * 가입 뒤 단계는 이미 있는 기록에서 세고, 로그인 전 단계는 기기마다 한 번씩만 센다. 누가 했는지는 없다.
 */
export default function AdminFunnel() {
  const navigate = useNavigate()
  const [rows, setRows] = useState<FunnelWeek[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      setRows(await fetchStartFunnel(8))
    } catch (err) {
      setError(err instanceof Error ? err.message : '불러오지 못했어요.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const signed = rows ? sum(rows, 'signed_up') : 0
  const previews = rows ? sum(rows, 'previews') : 0

  return (
    <div className="flex min-h-screen justify-center bg-[#e6e9ed]">
      <div className="relative flex min-h-screen w-full max-w-app flex-col bg-bg px-5 pb-16 shadow-[0_0_60px_rgba(0,0,0,0.06)]">
        <div className="sticky top-0 z-10 -mx-5 bg-bg px-5 pb-3 pt-4">
          <button
            onClick={() => navigate('/settings')}
            className="mb-2 text-ink active:opacity-60"
            aria-label="뒤로"
          >
            <ChevronLeft size={26} />
          </button>
          <div className="flex items-center justify-between">
            <h1 className="text-[22px] font-extrabold text-ink">처음 쓰는 사람 흐름</h1>
            <button
              onClick={load}
              disabled={loading}
              className="flex items-center gap-1 rounded-full bg-brand/10 px-3 py-1.5 text-[12px] font-bold text-brand active:bg-brand/20 disabled:opacity-40"
            >
              <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
              새로고침
            </button>
          </div>
          <p className="mt-1 text-[13px] text-sub">최근 8주 · 가입한 주 기준</p>
        </div>

        {loading && (
          <div className="flex flex-col items-center py-16">
            <div className="mb-3 h-7 w-7 animate-spin rounded-full border-[3px] border-line border-t-brand" />
            <p className="text-[13.5px] text-sub">세는 중…</p>
          </div>
        )}

        {error && (
          <Card className="mt-2">
            <p className="text-[14px] font-bold text-danger">{error}</p>
            <p className="mt-1.5 text-[13px] leading-relaxed text-sub">
              운영자 계정으로 로그인했는지, Supabase에 start-funnel.sql을 실행했는지 확인해 주세요.
            </p>
          </Card>
        )}

        {rows && !loading && (
          <div className="space-y-4">
            <Card>
              <h2 className="text-[15px] font-bold text-ink">가입한 뒤</h2>
              <p className="mt-0.5 text-[12.5px] text-cap">가입한 사람 중 몇 %가 여기까지 왔나</p>
              <div className="mt-3 space-y-2.5">
                {AFTER_SIGNUP.map(({ key, label }) => (
                  <FunnelBar key={key} label={label} n={sum(rows, key)} of={signed} />
                ))}
              </div>
            </Card>

            <Card>
              <h2 className="text-[15px] font-bold text-ink">로그인 전</h2>
              <p className="mt-0.5 text-[12.5px] text-cap">
                기기 수 · 12월 12일부터 세요. 예시를 본 기기 중 몇 %
              </p>
              <div className="mt-3 space-y-2.5">
                {BEFORE_LOGIN.map(({ key, label }) => (
                  <FunnelBar key={key} label={label} n={sum(rows, key)} of={previews} />
                ))}
              </div>
            </Card>

            <Card>
              <h2 className="text-[15px] font-bold text-ink">주별</h2>
              <div className="no-scrollbar -mx-1 mt-2 overflow-x-auto px-1">
                <table className="tnum w-full min-w-[420px] text-right text-[12px]">
                  <thead className="text-cap">
                    <tr>
                      <th className="py-1 text-left font-medium">주</th>
                      <th className="font-medium">가입</th>
                      <th className="font-medium">가계부</th>
                      <th className="font-medium">기록</th>
                      <th className="font-medium">예산</th>
                      <th className="font-medium">자산</th>
                      <th className="font-medium">1주 뒤</th>
                    </tr>
                  </thead>
                  <tbody className="text-ink">
                    {rows.map((r) => (
                      <tr key={r.week} className="border-t border-line/70">
                        <td className="py-1.5 text-left">{r.week.slice(5).replace('-', '/')}~</td>
                        <td>{r.signed_up}</td>
                        <td>{r.made_household}</td>
                        <td>{r.first_record}</td>
                        <td>{r.first_budget}</td>
                        <td>{r.first_asset}</td>
                        <td>{r.back_after_week}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-[11.5px] leading-relaxed text-cap">
                '1주 뒤'는 가입하고 7일이 지난 뒤에도 소비 기록을 한 사람이에요. 이번 주·지난주
                가입자는 아직 7일이 안 돼서 적게 나와요.
              </p>
            </Card>
          </div>
        )}
      </div>
    </div>
  )
}

function FunnelBar({ label, n, of }: { label: string; n: number; of: number }) {
  const p = pct(n, of)
  return (
    <div>
      <div className="flex items-baseline justify-between text-[13px]">
        <span className="font-medium text-ink">{label}</span>
        <span className="tnum text-sub">
          <b className="text-ink">{n.toLocaleString('ko-KR')}</b> · {p}%
        </span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-line">
        <div className="h-full rounded-full bg-brand" style={{ width: `${p}%` }} />
      </div>
    </div>
  )
}
