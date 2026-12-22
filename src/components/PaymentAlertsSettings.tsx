import { useCallback, useEffect, useState } from 'react'
import { fetchAutoLogKey } from '../lib/autoLog'
import {
  openPaymentAlertsSettings,
  paymentAlertsStatus,
  turnOffPaymentAlerts,
  turnOnPaymentAlerts,
  type PaymentAlertsStatus,
} from '../lib/paymentAlerts'
import { askPushPermission } from '../lib/pushNative'

const MAIN =
  'h-11 w-full rounded-btn bg-brand text-[14px] font-bold text-white active:bg-brand-dark disabled:opacity-40'
const SUB =
  'h-11 w-full rounded-btn bg-bg text-[13.5px] font-bold text-sub active:bg-line disabled:opacity-40'

/**
 * 설정 → 결제 알림 자동 기록, 안드로이드 앱 1.3.0부터 (2026-12-23)
 * 켜기 → 무엇을 읽는지 안내와 동의 → 폰 설정에서 '알림 읽기' 허용.
 * 안내는 구글 플레이 규칙(허용을 받기 전에, 앱 안에서, 무엇을·왜·어디로)이라 줄이거나 숨기지 않는다.
 */
export default function PaymentAlertsSettings({ householdId }: { householdId: string }) {
  const [st, setSt] = useState<PaymentAlertsStatus | null>(null)
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  const refresh = useCallback(async () => {
    try {
      setSt(await paymentAlertsStatus())
    } catch {
      setMsg('상태를 읽지 못했어요. 앱을 껐다 다시 열어 주세요')
    }
  }, [])

  useEffect(() => {
    void refresh()
    // 폰 설정에서 허용하고 돌아오면 바로 바뀌게
    const back = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [refresh])

  const allow = async () => {
    try {
      await openPaymentAlertsSettings()
    } catch {
      setMsg('폰 설정에서 "알림 읽기"를 찾아 모아불리를 켜 주세요')
    }
  }

  const agree = async () => {
    setBusy(true)
    setMsg('')
    try {
      const other = await fetchAutoLogKey()
      if (
        other.has &&
        !window.confirm(
          '전에 만든 전용 주소(MacroDroid·단축어)는 더 못 써요. 이 폰에서 바로 읽을까요?',
        )
      )
        return
      await turnOnPaymentAlerts(householdId)
      setAsking(false)
      // '적었어요' 알림을 띄울 권한. 거절해도 기록은 된다
      await askPushPermission()
      if (!st?.allowed) await allow()
      await refresh()
    } catch {
      setMsg('켜지 못했어요. 잠시 뒤 다시 해 주세요')
    } finally {
      setBusy(false)
    }
  }

  const off = async () => {
    if (!window.confirm('결제 알림 자동 기록을 끌까요?')) return
    setBusy(true)
    try {
      await turnOffPaymentAlerts()
      setMsg('껐어요')
    } catch {
      setMsg('이 폰에서는 껐어요. 인터넷이 되면 한 번 더 확인해 주세요')
    } finally {
      await refresh()
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3">
      {!asking && (
        <p className="text-[13px] leading-relaxed text-sub">
          카드·페이 결제 알림이 오면 가계부에 바로 적혀요. 취소 알림이 오면 저절로 지워요.
        </p>
      )}

      {st && !st.on && !asking && (
        <button onClick={() => setAsking(true)} className={MAIN}>
          켜기
        </button>
      )}

      {asking && (
        <section
          aria-label="결제 알림 읽기 동의"
          className="space-y-2.5 rounded-btn border border-brand/30 bg-brand/5 px-3.5 py-3"
        >
          <h3 className="text-[15px] font-bold text-ink">결제 알림을 읽어도 될까요?</h3>
          <p className="text-[13px] leading-relaxed text-ink">
            모아불리는 가계부에 결제를 자동으로 적으려고, 아래 카드·페이 앱의 <b>결제 알림 글</b>
            (금액, 가게 이름, 결제 수단, 결제 시각)을 읽어 모아불리 서버로 보내요.{' '}
            <b>앱을 닫아 두었거나 쓰지 않을 때도</b> 읽어요.
          </p>
          <ul className="list-disc space-y-1 pl-5 text-[12.5px] leading-relaxed text-sub">
            <li>
              읽는 앱: 신한 SOL페이, KB Pay, 현대카드, 모니모, 디지로카, 우리WON카드, 하나Pay, NH
              pay, 페이북, 토스, 카카오페이, 네이버페이, 페이코, 삼성 월렛, 카카오뱅크, 케이뱅크
            </li>
            <li>카톡, 문자와 다른 앱의 알림 내용은 보지 않아요</li>
            <li>알림 글은 읽고 나서 저장하지 않아요. 가계부에 적을 내용만 남겨요</li>
            <li>광고에 쓰거나 다른 곳에 팔지 않아요. 여기서 언제든 끌 수 있어요</li>
          </ul>
          <button onClick={() => void agree()} disabled={busy} className={MAIN}>
            동의하고 켜기
          </button>
          <button onClick={() => setAsking(false)} disabled={busy} className={SUB}>
            안 할래요
          </button>
        </section>
      )}

      {st?.on && !st.allowed && (
        <div className="space-y-2.5 rounded-btn border border-brand/30 bg-brand/5 px-3.5 py-3">
          <p className="text-[14px] font-bold text-ink">한 단계 남았어요</p>
          <p className="text-[13px] leading-relaxed text-sub">
            폰 설정에서 <b>모아불리 결제 알림 읽기</b>를 켜 주세요. 폰에서 보여 주는 안내는 모든
            알림을 말하지만, 모아불리는 카드·페이 앱의 결제 알림만 읽어요.
          </p>
          <button onClick={() => void allow()} className={MAIN}>
            허용하러 가기
          </button>
        </div>
      )}

      {st?.on && st.allowed && (
        <div className="rounded-btn bg-bg px-3 py-2.5 text-[12.5px] leading-relaxed text-sub">
          <p className="text-[13.5px] font-bold text-ink">켜져 있어요</p>
          <p>
            {st.apps.length
              ? `이 폰에서 읽는 앱: ${st.apps.join(', ')}`
              : '이 폰에는 아직 읽을 수 있는 카드·페이 앱이 없어요'}
          </p>
          <p>그 앱에서 결제 알림을 켜 두어야 적을 수 있어요</p>
        </div>
      )}

      {st?.on && (
        <button onClick={() => void off()} disabled={busy} className={SUB}>
          끄기
        </button>
      )}

      {msg && <p className="text-[12.5px] font-medium text-brand">{msg}</p>}
    </div>
  )
}
