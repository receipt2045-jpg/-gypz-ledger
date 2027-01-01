import type { LoadState } from '../lib/useConfessionsSince'

/** 지난 소비 기록을 다 읽기 전에는 모자란 합계 대신 이 줄을 보여 준다 */
export default function OlderRecordsNotice({
  state,
  onRetry,
}: {
  state: LoadState
  onRetry: () => void
}) {
  if (state === 'ready') return null
  return (
    <div
      role="status"
      className="flex items-center justify-between gap-3 rounded-btn bg-bg px-3.5 py-3 text-[13px] leading-relaxed text-sub"
    >
      <span>
        {state === 'loading'
          ? '지난 소비 기록을 불러오는 중이에요'
          : '지난 소비 기록을 못 불러왔어요'}
      </span>
      {state === 'error' && (
        <button onClick={onRetry} className="shrink-0 font-bold text-brand">
          다시 불러오기
        </button>
      )}
    </div>
  )
}
