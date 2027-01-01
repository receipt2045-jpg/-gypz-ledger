import { useState } from 'react'
import { Plus } from 'lucide-react'
import AmountInput from './AmountInput'
import SheetTable, { md } from './SheetTable'
import { DateCell, NumberCell, SelectCell, TextCell } from './SheetCells'
import { formatWon } from '../lib/format'
import { OCCASION_CATEGORIES } from '../lib/constants'
import type { OccasionEntry } from '../types'

/**
 * 비정기 지출 목록/입력.
 * - 가계부 탭: onAdd를 넘겨 입력 가능 (기록은 지출이 생긴 그 달에 한다)
 * - 연간 리포트: onAdd 없이 조회·삭제만 (연간 합계 확인용)
 */
export default function OccasionSection({
  items,
  yearItems,
  yearTotal,
  defaultDate,
  onAdd,
  onRemove,
  onUpdate,
  emptyText = '아직 기록이 없어요 · 예산이 무너지는 건 대개 비정기 지출이에요',
  open: openProp,
  onOpenChange,
  logged = [],
}: {
  items: OccasionEntry[]
  // 올해 전체 기록 — 넘기면 '올해 전체 보기' 토글이 생긴다.
  // 일년치를 몰아 적은 집이 "합계만 뜨고 내역이 안 보여요"가 되는 걸 막는다.
  yearItems?: OccasionEntry[]
  yearTotal: number
  defaultDate?: string
  onAdd?: (e: Omit<OccasionEntry, 'id'>) => void
  onRemove: (id: string) => void
  /** 칸에서 바로 고치기 (2026-11-26) — 없으면 보기만 */
  onUpdate?: (id: string, patch: Partial<Omit<OccasionEntry, 'id'>>) => void
  emptyText?: string
  // 폼 열림을 밖에서 제어할 때 (가계부 탭 상단 '비정기 지출 입력' 버튼)
  open?: boolean
  onOpenChange?: (v: boolean) => void
  /** 소비 기록에 이미 적은 경조사·여행 등 — 두 번 적지 않게 알려 준다 */
  logged?: { category: string; amount: number }[]
}) {
  const [selfOpen, setSelfOpen] = useState(false)
  const open = openProp ?? selfOpen
  const setOpen = (v: boolean) => (onOpenChange ? onOpenChange(v) : setSelfOpen(v))
  const [date, setDate] = useState(defaultDate ?? '')
  // 달을 옮기면 기본 날짜도 따라간다 — 처음 열었던 달에 머물면
  // 엉뚱한 달로 저장되고 보는 달 목록에서 사라진다
  const [prevDefault, setPrevDefault] = useState(defaultDate)
  if (defaultDate !== prevDefault) {
    setPrevDefault(defaultDate)
    setDate(defaultDate ?? '')
  }
  const [category, setCategory] = useState(OCCASION_CATEGORIES[0])
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState(0)
  // 빈 칸이 있으면 눌러도 아무 반응이 없었다 — 무엇을 채워야 하는지 알려 준다 (사용성 점검 3순위, 2026-12-08)
  const [missing, setMissing] = useState('')

  const submit = () => {
    if (!onAdd) return
    const need = [!date && '날짜', !title.trim() && '내용', amount <= 0 && '금액'].filter(Boolean)
    if (need.length) {
      setMissing(`${need.join('·')}을 넣어 주세요`)
      return
    }
    setMissing('')
    onAdd({ date, category, title: title.trim(), amount })
    setTitle('')
    setAmount(0)
    setOpen(false)
  }

  // '올해 전체 보기' — 보는 달 밖에 기록이 있을 때만 토글을 보여준다
  const [showYear, setShowYear] = useState(false)
  const hiddenCount = yearItems ? yearItems.length - items.length : 0
  const shown = showYear && yearItems ? yearItems : items

  return (
    <div className="rounded-card bg-card px-5 py-4 shadow-card">
      <div className="mb-1 flex items-center justify-between">
        <h2 className="text-[15px] font-bold text-ink">비정기 지출</h2>
        {onAdd && (
          <button
            onClick={() => setOpen(!open)}
            className="flex items-center gap-1 rounded-full bg-brand/10 px-2.5 py-1 text-[12px] font-bold text-brand"
          >
            <Plus size={14} /> 추가
          </button>
        )}
      </div>
      <p className="mb-2 text-[12px] text-cap">
        경조사·명절·자동차 보험·세금처럼 <b className="font-semibold">가끔 나가는 큰돈</b>이에요.
        장보기·주유처럼 매달 쓰는 돈은 소비 기록에만 적어요 · 올해{' '}
        <span className="tnum font-semibold text-sub">{formatWon(yearTotal)}</span>
      </p>
      {logged.length > 0 && (
        <p className="tnum mb-2 rounded-btn bg-bg px-3 py-2 text-[12px] leading-relaxed text-sub">
          소비 기록에 적은 {logged.map((l) => `${l.category} ${formatWon(l.amount)}`).join(' · ')}은
          이미 쓴 돈에 들어갔어요. 여기에 또 적지 않아도 돼요
        </p>
      )}
      {!onAdd && (
        <p className="mb-2 text-[12px] text-cap">기록은 가계부 탭에서 하고, 여기선 모아 봐요</p>
      )}

      {onAdd && open && (
        <div className="mb-3 space-y-2 rounded-btn bg-bg p-3">
          <div className="flex gap-2">
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="tnum flex-1 rounded-btn border border-line bg-white px-3 py-2.5 text-[14px] text-ink outline-none focus:border-brand"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-btn border border-line bg-white px-3 py-2.5 text-[14px] text-ink outline-none focus:border-brand"
            >
              {OCCASION_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="내용 (예: 친구 결혼식)"
            className="w-full rounded-btn border border-line bg-white px-3 py-2.5 text-[14px] text-ink outline-none focus:border-brand placeholder:text-cap"
          />
          <AmountInput value={amount} onChange={setAmount} placeholder="금액" />
          {missing && (
            <p role="alert" className="text-[12.5px] font-medium text-danger">
              {missing}
            </p>
          )}
          <button
            onClick={submit}
            className="h-11 w-full rounded-btn bg-brand text-[15px] font-bold text-white active:bg-brand-dark"
          >
            추가하기
          </button>
        </div>
      )}

      {/* 엑셀처럼 표로 (2026-11-25 결영 요청) — 칸 이름 옆 ▾ 거르기, 칸을 눌러 바로 고치기 (2026-11-26) */}
      {shown.length === 0 ? (
        <p className="py-3 text-center text-[13px] text-cap">{emptyText}</p>
      ) : (
        <SheetTable
          rows={shown}
          rowKey={(o) => o.id}
          minWidth={480}
          cols={[
            {
              key: 'date',
              label: '날짜',
              width: 66,
              align: 'center',
              cell: (o) =>
                onUpdate ? (
                  <DateCell
                    label={`${o.title} 날짜`}
                    value={o.date}
                    shown={<span className="tnum text-sub">{md(o.date)}</span>}
                    onCommit={(date) => onUpdate(o.id, { date })}
                  />
                ) : (
                  md(o.date)
                ),
              tone: () => 'text-sub tnum',
              filter: { get: (o) => o.date, label: md },
            },
            {
              key: 'category',
              label: '종류',
              width: 112,
              cell: (o) =>
                onUpdate ? (
                  <SelectCell
                    label={`${o.title} 종류`}
                    value={o.category}
                    options={(OCCASION_CATEGORIES.includes(o.category)
                      ? OCCASION_CATEGORIES
                      : [o.category, ...OCCASION_CATEGORIES]
                    ).map((c) => ({ value: c, label: c }))}
                    onChange={(category) => onUpdate(o.id, { category })}
                  />
                ) : (
                  o.category
                ),
              filter: { get: (o) => o.category },
            },
            {
              key: 'title',
              label: '내용',
              cell: (o) =>
                onUpdate ? (
                  <TextCell
                    label={`${o.title} 내용`}
                    value={o.title}
                    required
                    onCommit={(title) => onUpdate(o.id, { title })}
                  />
                ) : (
                  o.title
                ),
              filter: { get: (o) => o.title, text: true },
            },
            {
              key: 'amount',
              label: '금액',
              width: 108,
              align: 'right',
              cell: (o) =>
                onUpdate ? (
                  <NumberCell
                    label={`${o.title} 금액`}
                    value={o.amount}
                    onCommit={(amount) => onUpdate(o.id, { amount })}
                    className="font-bold text-ink"
                  />
                ) : (
                  o.amount.toLocaleString('ko-KR')
                ),
              tone: () => 'font-bold text-ink tnum',
            },
          ]}
          onRemove={(o) => onRemove(o.id)}
          removeConfirm={(o) => `${o.title} ${formatWon(o.amount)}을 지울까요?`}
          summary={(rows) => (
            <b className="text-ink">{formatWon(rows.reduce((a, o) => a + o.amount, 0))}</b>
          )}
        />
      )}

      {hiddenCount > 0 && (
        <button
          onClick={() => setShowYear(!showYear)}
          className="mt-1 w-full py-2 text-center text-[12.5px] font-bold text-brand active:opacity-60"
        >
          {showYear ? '이 달 것만 보기' : `올해 전체 보기 · ${yearItems?.length}건`}
        </button>
      )}
    </div>
  )
}
