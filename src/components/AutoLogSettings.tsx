import { useEffect, useState } from 'react'
import { Copy, KeyRound } from 'lucide-react'
import { useLedgerStore } from '../lib/store'
import {
  AUTO_LOG_URL,
  fetchAutoLogKey,
  issueAutoLogKey,
  revokeAutoLogKey,
  type AutoLogKeyState,
} from '../lib/autoLog'

const when = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleString('ko-KR', {
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
    : ''

/**
 * 설정 → 결제 알림 자동 기록 (2026-12-19)
 * 내 전용 키를 받아 아이폰 단축어(또는 안드로이드 자동화 앱)에 넣으면, 결제 알림이 올 때마다
 * 기록 화면 위에 '결제 알림 N건이 왔어요'가 뜬다. 키는 만들 때 한 번만 보여 준다.
 */
export default function AutoLogSettings() {
  const householdId = useLedgerStore((s) => s.householdId)
  const sample = useLedgerStore((s) => s.sample)
  const [state, setState] = useState<AutoLogKeyState | null>(null)
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!householdId || sample) return
    fetchAutoLogKey()
      .then(setState)
      .catch(() => setState({ has: false }))
  }, [householdId, sample])

  if (!householdId || sample) {
    return <p className="text-[13px] text-sub">로그인하면 쓸 수 있어요</p>
  }

  const issue = async () => {
    if (busy) return
    if (
      state?.has &&
      !window.confirm('새 키를 만들면 지금 단축어에 넣은 키는 더 못 써요. 새로 만들까요?')
    )
      return
    setBusy(true)
    setMsg('')
    try {
      const k = await issueAutoLogKey(householdId)
      setKey(k)
      setState({ has: true, createdAt: new Date().toISOString() })
      setOpen(true)
    } catch {
      setMsg('키를 만들지 못했어요. 잠시 뒤 다시 해 주세요')
    }
    setBusy(false)
  }

  const revoke = async () => {
    if (busy || !window.confirm('자동 기록을 끌까요? 단축어에 넣은 키를 더 못 써요')) return
    setBusy(true)
    try {
      await revokeAutoLogKey()
      setKey('')
      setState({ has: false })
      setMsg('껐어요')
    } catch {
      setMsg('끄지 못했어요. 잠시 뒤 다시 해 주세요')
    }
    setBusy(false)
  }

  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setMsg(`${label} 복사했어요`)
    } catch {
      setMsg('복사가 안 돼요. 길게 눌러 직접 복사해 주세요')
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-[13px] leading-relaxed text-sub">
        카드·페이 결제 알림이 오면 단축어가 모아불리로 보내요. 바로 적지 않고, 기록 화면에서 한 번
        확인하고 적어요.
      </p>

      {state?.has && !key && (
        <p className="rounded-btn bg-bg px-3 py-2 text-[12.5px] text-sub">
          키 있음 ·{' '}
          {state.lastUsedAt ? `마지막 알림 ${when(state.lastUsedAt)}` : '아직 받은 알림 없음'}
        </p>
      )}

      {key && (
        <div className="space-y-2 rounded-btn border border-brand/30 bg-brand/5 px-3 py-3">
          <p className="text-[13px] font-bold text-ink">내 전용 키 (지금 한 번만 보여요)</p>
          <p className="break-all rounded bg-white px-2 py-1.5 font-mono text-[12px] text-ink">
            {key}
          </p>
          <button
            onClick={() => void copy(key, '키를')}
            className="flex h-10 w-full items-center justify-center gap-1.5 rounded-btn bg-brand text-[14px] font-bold text-white active:bg-brand-dark"
          >
            <Copy size={15} /> 키 복사하기
          </button>
          <p className="text-[12px] text-cap">
            다른 사람에게 보여 주지 마세요. 잃어버리면 새로 만들면 돼요
          </p>
        </div>
      )}

      <div className="flex gap-2">
        <button
          onClick={() => void issue()}
          disabled={busy || state === null}
          className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-btn bg-ink text-[14px] font-bold text-white active:opacity-80 disabled:opacity-40"
        >
          <KeyRound size={15} /> {state?.has ? '새 키 만들기' : '내 전용 키 만들기'}
        </button>
        {state?.has && (
          <button
            onClick={() => void revoke()}
            disabled={busy}
            className="h-11 rounded-btn bg-bg px-4 text-[13.5px] font-bold text-sub active:bg-line"
          >
            끄기
          </button>
        )}
      </div>

      <button
        onClick={() => setOpen((v) => !v)}
        className="text-[13px] font-bold text-brand"
        aria-expanded={open}
      >
        {open ? '단축어 만드는 법 접기' : '아이폰 단축어 만드는 법 보기'}
      </button>

      {open && (
        <div className="space-y-3 rounded-btn bg-bg px-3.5 py-3 text-[13px] leading-relaxed text-ink">
          <section>
            <p className="font-bold">1. 단축어 만들기</p>
            <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-sub">
              <li>
                단축어 앱 → 오른쪽 위 <b>+</b> → 이름 <b>모아불리 자동 기록</b>
              </li>
              <li>
                <b>URL 콘텐츠 가져오기</b> 동작 추가
              </li>
              <li>
                URL:{' '}
                <button
                  onClick={() => void copy(AUTO_LOG_URL, '주소를')}
                  className="font-mono text-brand underline"
                >
                  {AUTO_LOG_URL}
                </button>
              </li>
              <li>
                방법 <b>POST</b> · 헤더 <b>Authorization</b> = <b>Bearer 내 키</b> (Bearer 뒤에 한
                칸 띄우고 키)
              </li>
              <li>
                요청 본문 <b>JSON</b> · 키 <b>raw_text</b> = <b>단축어 입력</b>
              </li>
            </ol>
          </section>
          <section>
            <p className="font-bold">2. 자동화 연결</p>
            <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-sub">
              <li>단축어 앱 아래 자동화 → +</li>
              <li>
                <b>앱 알림</b>을 고르고 카드사 앱·토스·카카오페이·네이버페이를 체크해요. 앱 알림이
                없으면 <b>메시지</b>를 고르고 포함 단어에 <b>승인</b>을 넣어요(카드 승인 문자)
              </li>
              <li>
                <b>즉시 실행</b>으로 두고, 방금 만든 <b>모아불리 자동 기록</b>을 골라요
              </li>
            </ol>
          </section>
          <p className="text-[12px] text-cap">
            취소·거절·인증번호·이체 알림은 적지 않아요. 같은 결제 알림이 3분 안에 여러 번 와도 한
            건으로 받아요. 안드로이드는 자동화 앱(MacroDroid 등)에서 같은 주소로 보내면 돼요.
          </p>
        </div>
      )}

      {msg && <p className="text-[12.5px] font-medium text-brand">{msg}</p>}
    </div>
  )
}
