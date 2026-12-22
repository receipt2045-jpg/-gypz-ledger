/** 화면 안에서 '우리 부부 가계부 만들기'를 누를 때 보내는 신호 — 예시 보기(App Preview)가 받아 가입 화면으로 넘긴다 (2026-12-14) */
export const START_LEDGER_EVENT = 'moabuli:start-ledger'
/** 로그인 없이 쓰는 사람이 설정에서 '로그인하기'를 눌렀을 때 */
export const LOGIN_EVENT = 'moabuli:login'

/**
 * 로그인 전 둘러보기 안내 바 — 화면 맨 위에 있고 스크롤하면 같이 올라간다.
 * (예전엔 떠 있어서 위에 붙는 머리말·뒤로가기·진행 막대를 가렸다, 2026-11-19 점검)
 * 예시라는 걸 분명히 하고, 우리 부부 것으로 쓰려면 가입하라고 한 줄로 부른다.
 */
export default function PreviewBar({
  onStart,
  onLogin,
  onGuest,
}: {
  onStart: () => void
  onLogin: () => void
  /** 로그인 없이 빈 가계부로 써 보기 (2026-12-12) */
  onGuest?: () => void
}) {
  return (
    <div className="relative z-50 mx-auto w-full max-w-app px-3 pt-2 lg:max-w-[720px]">
      <div className="flex items-center justify-between gap-2 rounded-card bg-ink py-2 pl-4 pr-2 text-white shadow-lg">
        <div className="min-w-0">
          <p className="truncate text-[13px] font-bold">예시 가계부예요</p>
          {onGuest ? (
            <button
              onClick={onGuest}
              className="block max-w-full truncate text-[11px] font-bold text-white/80 underline underline-offset-2 active:text-white"
            >
              로그인 없이 내 걸로 써 보기
            </button>
          ) : (
            <p className="truncate text-[11px] text-white/60">눌러 봐도 저장되지 않아요</p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            onClick={onLogin}
            className="rounded-full px-2.5 py-1.5 text-[12px] font-bold text-white/70 active:text-white"
          >
            로그인
          </button>
          <button
            onClick={onStart}
            className="rounded-full bg-brand px-3.5 py-2 text-[12.5px] font-bold text-white active:bg-brand-dark"
          >
            우리 부부 가계부 만들기
          </button>
        </div>
      </div>
    </div>
  )
}
