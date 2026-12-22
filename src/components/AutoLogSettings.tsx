import { useEffect, useState } from 'react'
import { Copy, KeyRound } from 'lucide-react'
import { useLedgerStore } from '../lib/store'
import {
  AUTO_LOG_SHORTCUT_URL,
  AUTO_LOG_URL,
  fetchAutoLogKey,
  issueAutoLogKey,
  revokeAutoLogKey,
  type AutoLogKeyState,
} from '../lib/autoLog'
import { paymentAlertsSupported } from '../lib/paymentAlerts'
import PaymentAlertsSettings from './PaymentAlertsSettings'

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
 * 내 전용 주소를 아이폰 단축어(또는 안드로이드 자동화 앱)에 넣으면, 결제 알림이 올 때마다
 * 가계부에 바로 적힌다(12-20부터, lib/autoLogApply). 주소(키)는 만들 때 한 번만 보여 준다.
 * 안드로이드 앱 1.3.0부터는 앱이 직접 읽어서 주소가 필요 없다(12-23, PaymentAlertsSettings).
 */
export default function AutoLogSettings() {
  const householdId = useLedgerStore((s) => s.householdId)
  const sample = useLedgerStore((s) => s.sample)
  const [state, setState] = useState<AutoLogKeyState | null>(null)
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [open, setOpen] = useState(false)
  const [os, setOs] = useState<'ios' | 'android'>(
    /android/i.test(navigator.userAgent) ? 'android' : 'ios',
  )
  const myUrl = key ? `${AUTO_LOG_URL}/${key}` : ''

  useEffect(() => {
    if (!householdId || sample) return
    fetchAutoLogKey()
      .then(setState)
      .catch(() => setState({ has: false }))
  }, [householdId, sample])

  if (!householdId || sample) {
    return <p className="text-[13px] text-sub">로그인하면 쓸 수 있어요</p>
  }
  if (paymentAlertsSupported()) return <PaymentAlertsSettings householdId={householdId} />

  const issue = async () => {
    if (busy) return
    if (
      state?.has &&
      !window.confirm('새 주소를 만들면 지금 아이폰에 넣은 주소는 더 못 써요. 새로 만들까요?')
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
      setMsg('주소를 만들지 못했어요. 잠시 뒤 다시 해 주세요')
    }
    setBusy(false)
  }

  const revoke = async () => {
    if (busy || !window.confirm('자동 기록을 끌까요? 아이폰에 넣은 주소를 더 못 써요')) return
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
        카드·페이 결제 알림이 오면 가계부에 바로 적혀요. 쓴 사람·카드·카테고리도 알아서 넣고, 취소
        알림이 오면 저절로 지워요.
      </p>

      {state?.has && !key && (
        <p className="rounded-btn bg-bg px-3 py-2 text-[12.5px] text-sub">
          연결됨 ·{' '}
          {state.lastUsedAt ? `마지막 알림 ${when(state.lastUsedAt)}` : '아직 받은 알림 없음'}
        </p>
      )}

      {key && (
        <div className="space-y-2 rounded-btn border border-brand/30 bg-brand/5 px-3 py-3">
          <p className="text-[13px] font-bold text-ink">내 전용 주소 (지금 한 번만 보여요)</p>
          <p className="break-all rounded bg-white px-2 py-1.5 font-mono text-[11.5px] text-ink">
            {myUrl}
          </p>
          <button
            onClick={() => void copy(myUrl, '주소를')}
            className="flex h-10 w-full items-center justify-center gap-1.5 rounded-btn bg-brand text-[14px] font-bold text-white active:bg-brand-dark"
          >
            <Copy size={15} /> 내 주소 복사하기
          </button>
          <p className="text-[12px] text-cap">
            이 주소가 곧 열쇠예요. 다른 사람에게 보여 주지 마세요. 잃어버리면 새로 만들면 돼요
          </p>
        </div>
      )}

      <div className="flex gap-2">
        <button
          onClick={() => void issue()}
          disabled={busy || state === null}
          className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-btn bg-ink text-[14px] font-bold text-white active:opacity-80 disabled:opacity-40"
        >
          <KeyRound size={15} /> {state?.has ? '새 주소 만들기' : '내 전용 주소 만들기'}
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
        {open ? '연결하는 법 접기' : '휴대폰에 연결하는 법 보기 (2분)'}
      </button>

      {open && (
        <div className="space-y-2.5 rounded-btn bg-bg px-3.5 py-3">
          <div className="flex gap-1.5" role="tablist">
            {(['ios', 'android'] as const).map((p) => (
              <button
                key={p}
                role="tab"
                aria-selected={os === p}
                onClick={() => setOs(p)}
                className={`h-8 flex-1 rounded-btn text-[13px] font-bold ${
                  os === p ? 'bg-ink text-white' : 'bg-white text-sub'
                }`}
              >
                {p === 'ios' ? '아이폰' : '안드로이드'}
              </button>
            ))}
          </div>
          {os === 'ios' ? (
            <ol className="list-decimal space-y-2 pl-5 text-[13px] leading-relaxed text-ink">
              <li>
                위에서 <b>내 주소 복사하기</b>를 눌러요
              </li>
              {AUTO_LOG_SHORTCUT_URL ? (
                <li>
                  <a
                    href={AUTO_LOG_SHORTCUT_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="font-bold text-brand underline"
                  >
                    모아불리 단축어 받기
                  </a>{' '}
                  → <b>단축어 추가</b> → 주소를 묻는 칸에 붙여 넣어요
                </li>
              ) : (
                <li>
                  단축어 앱 → <b>+</b> → <b>URL 콘텐츠 가져오기</b>를 넣고 URL 칸에 주소를 붙여
                  넣어요. 그 칸의 <b>&gt;</b>를 눌러 방법은 <b>POST</b>, 요청 본문은 <b>파일</b>,
                  파일 칸은 <b>단축어 입력</b>. 이름은 <b>모아불리 자동 기록</b>
                </li>
              )}
              <li>
                단축어 앱 아래 <b>자동화</b> → <b>+</b> → <b>앱 알림</b>(없으면 <b>메시지</b>에 포함
                단어 <b>승인</b>)을 골라 카드사 앱·토스·카카오페이를 체크해요
              </li>
              <li>
                <b>즉시 실행</b> → 다음 → <b>모아불리 자동 기록</b>을 골라요. 끝!
              </li>
            </ol>
          ) : (
            <ol className="list-decimal space-y-2 pl-5 text-[13px] leading-relaxed text-ink">
              <li>
                위에서 <b>내 주소 복사하기</b>를 눌러요
              </li>
              <li>
                플레이 스토어에서 <b>MacroDroid</b>(무료)를 받아 <b>매크로 추가</b>
              </li>
              <li>
                트리거: <b>알림</b> → <b>알림 수신</b> → 카드사 앱·토스·카카오페이를 골라요
              </li>
              <li>
                동작: <b>HTTP 요청</b> → 방법 <b>POST</b>, URL에 복사한 주소, 본문에{' '}
                <b>알림 내용</b>(매직 텍스트 [notification])을 넣어요. 끝!
              </li>
            </ol>
          )}
          <p className="text-[12px] text-cap">
            메뉴 이름은 버전에 따라 조금 다를 수 있어요. 취소·거절·인증번호·이체 알림은 적지 않고,
            같은 결제 알림이 3분 안에 여러 번 와도 한 번만 적어요.
          </p>
        </div>
      )}

      {msg && <p className="text-[12.5px] font-medium text-brand">{msg}</p>}
    </div>
  )
}
