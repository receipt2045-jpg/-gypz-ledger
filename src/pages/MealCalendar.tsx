import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { ShoppingCart } from 'lucide-react'
import ShareArticle, { ShareHero, ShareSection } from '../components/ShareArticle'
import data from '../lib/mealCalendar-2026-12.json'

/**
 * 12월 식단 달력 (2026-11-30) — moabuli.com/meals, 로그인 없이 열리는 공개 페이지.
 * 원고: 노션 받은함 「12월 식단 달력 모아불리 구현 요청」(피클, meal-calendar-2026-12.json).
 * 메뉴·재료·값은 원고 그대로, 아이 별명만 '아기'로 바꿨다. 쿠팡 링크는 품목 검색 결과로 가는 파트너스 딥링크(11-30).
 * 장보기 체크는 그 폰에만 남는다(localStorage).
 */

type Day = (typeof data.days)[number]
type Meal = Day['meals'][number]
type Shop = (typeof data.shopping)[number]

const DISCLOSURE = '이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.'
// 달력은 일요일부터 (2026-11-30 결영 요청)
const WEEK = ['일', '월', '화', '수', '목', '금', '토']
const won = (n: number) => `${n.toLocaleString('ko-KR')}원`
const md = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`

/** 원고의 **굵게** 만 살린다 */
function Rich({ text }: { text: string }) {
  const parts = text.split(/\*\*(.+?)\*\*/g)
  return (
    <>
      {parts.map((p, i) =>
        i % 2 ? (
          <b key={i} className="font-bold text-ink">
            {p}
          </b>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  )
}

function kstToday() {
  return new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10)
}

export default function MealCalendar() {
  const { meta, days, shopping } = data
  const today = kstToday()
  const [tab, setTab] = useState<'cal' | 'shop'>('cal')
  const [sel, setSel] = useState(() => (days.some((d) => d.date === today) ? today : days[0].date))
  const [shopId, setShopId] = useState(() => days.find((d) => d.date === sel)?.shopping_id ?? shopping[0].id)
  const day = days.find((d) => d.date === sel) ?? days[0]

  const openShop = (id: string) => {
    setShopId(id)
    setTab('shop')
  }
  const pick = (d: Day) => {
    setSel(d.date)
    // 고른 날을 덮는 장보기 회차 — 그날 이전 가장 가까운 장보는 날
    const prev = [...days].reverse().find((x) => x.date <= d.date && x.is_shopping_day)
    if (prev?.shopping_id) setShopId(prev.shopping_id)
  }

  return (
    <ShareArticle
      kind="guide"
      toc={[
        { no: 1, title: tab === 'cal' ? '달력' : '장보기 리스트' },
        { no: 2, title: '이 식단의 기준' },
      ]}
      hero={
        <ShareHero
          kicker="결영이네 · 집밥 식단 달력"
          title={<>🗓️ {meta.title}</>}
          lead={
            <>
              {meta.subtitle}
              <span className="mt-2 block text-[14px] text-white/60">
                {meta.serving_basis} · 장보기 월·목 8회차
              </span>
            </>
          }
        />
      }
      sources={
        <>
          <p className="font-semibold text-sub">알아 둘 것</p>
          <ul className="mt-1.5 space-y-1">
            <li>· {meta.price_basis.replace(/\*\*/g, '')}</li>
            {meta.cautions.map((c) => (
              <li key={c}>· {c}</li>
            ))}
            <li>· {DISCLOSURE}</li>
            <li>· 장보기에 체크한 건 이 폰에만 남아요.</li>
          </ul>
        </>
      }
    >
      <div className="sticky top-0 z-10 -mx-1 mb-1 flex gap-1 rounded-2xl bg-white/95 p-1 backdrop-blur">
        {(
          [
            ['cal', '📅 달력'],
            ['shop', '🛒 장보기 리스트'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            aria-pressed={tab === k}
            className={`flex-1 rounded-xl py-3 text-[16px] font-extrabold ${
              tab === k ? 'bg-ink text-white' : 'bg-bg text-sub'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'cal' ? (
        <ShareSection no={1} title="달력">
          <Calendar days={days} sel={sel} today={today} onPick={pick} />
          <DayDetail day={day} onShop={openShop} />
        </ShareSection>
      ) : (
        <ShareSection no={1} title="장보기 리스트">
          <ShopList shopping={shopping} id={shopId} onPick={setShopId} />
        </ShareSection>
      )}

      <ShareSection no={2} title="이 식단의 기준">
        <ul className="space-y-2">
          {meta.standard_items.map((s) => (
            <li key={s} className="rounded-2xl bg-bg px-4 py-3 text-[15px] text-ink">
              · {s}
            </li>
          ))}
        </ul>
        <Box title="장보는 날">
          <Rich text={meta.shopping_rule} />
        </Box>
        <Box title="안전 규칙">
          <ul className="space-y-1">
            {meta.safety_rules.map((s) => (
              <li key={s}>
                · <Rich text={s} />
              </li>
            ))}
          </ul>
        </Box>
        <Box title="15분에 끝내는 순서">
          <ul className="space-y-1">
            {meta.common_cooking_rules.map((s) => (
              <li key={s}>
                · <Rich text={s} />
              </li>
            ))}
          </ul>
        </Box>
        <Box title="예산">
          <Rich text={meta.budget_note} />
          <span className="mt-1 block">
            4주 장보기 {won(meta.grand_total.shopping_won)} + 제철 과일 {won(meta.grand_total.fruit_won)}
          </span>
        </Box>
        <Box title="단백질">
          <Rich text={meta.protein_daily_note} />
        </Box>
        <Box title="🎄 성탄절">
          <Rich text={meta.christmas_note.replace(/^🎄\s*/, '')} />
        </Box>
      </ShareSection>
    </ShareArticle>
  )
}

function Box({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mt-3 rounded-2xl bg-bg px-4 py-3.5">
      <p className="text-[15px] font-extrabold text-ink">{title}</p>
      <div className="mt-1 text-[14px] leading-relaxed text-sub">{children}</div>
    </div>
  )
}

function Calendar({
  days,
  sel,
  today,
  onPick,
}: {
  days: Day[]
  sel: string
  today: string
  onPick: (d: Day) => void
}) {
  // 날짜의 실제 요일로 칸을 잡는다 — 첫 줄 앞·끝 줄 뒤는 빈칸
  const lead = days.length ? new Date(`${days[0].date}T12:00:00`).getDay() : 0
  const cells: (Day | null)[] = [...Array<null>(lead).fill(null), ...days]
  while (cells.length % 7) cells.push(null)
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7))
  return (
    <div>
      <div className="grid grid-cols-7 gap-1 text-center text-[13px] font-bold text-cap">
        {WEEK.map((w) => (
          <div key={w} className={w === '일' ? 'text-[#E5484D]' : ''}>
            {w}
          </div>
        ))}
      </div>
      {weeks.map((ws, i) => (
        <div key={i} className="mt-1 grid grid-cols-7 gap-1">
          {ws.map((d, j) => {
            if (!d) return <div key={`blank-${i}-${j}`} />
            const out = d.meals.some((m) => m.is_dining_out)
            const on = d.date === sel
            const first = d.meals.find((m) => !m.is_dining_out)
            return (
              <button
                key={d.date}
                type="button"
                onClick={() => onPick(d)}
                aria-pressed={on}
                aria-label={`${md(d.date)} ${d.weekday}요일${d.is_shopping_day ? ' 장보는 날' : ''}`}
                className={`flex min-h-[68px] min-w-0 flex-col items-center overflow-hidden rounded-xl px-0.5 pb-1 pt-1.5 ${
                  on ? 'bg-ink text-white' : d.is_shopping_day ? 'bg-orange-50' : 'bg-bg'
                } ${d.date === today && !on ? 'ring-2 ring-brand' : ''}`}
              >
                <span className={`text-[15px] font-extrabold ${!on && d.weekday === '일' ? 'text-[#E5484D]' : ''}`}>
                  {Number(d.date.slice(8, 10))}
                </span>
                {d.is_shopping_day && (
                  <span
                    className={`mt-0.5 rounded-full px-1.5 text-[10px] font-extrabold ${
                      on ? 'bg-white text-ink' : 'bg-[#F97316] text-white'
                    }`}
                  >
                    장보기
                  </span>
                )}
                <span className={`mt-auto line-clamp-2 w-full overflow-hidden break-all text-[10px] leading-tight ${on ? 'text-white/80' : 'text-cap'}`}>
                  {first ? first.title.split(' · ')[1] ?? first.title : ''}
                  {out ? (first ? ' · 외식' : '외식') : ''}
                </span>
              </button>
            )
          })}
        </div>
      ))}
      <p className="mt-2 flex items-center gap-2 text-[12px] text-cap">
        <span className="inline-block h-3 w-3 rounded bg-orange-50 ring-1 ring-[#F97316]/40" /> 장보는 날(월·목 15:30)
        · 날짜를 누르면 그날 식단과 레시피가 나와요
      </p>
    </div>
  )
}

function DayDetail({ day, onShop }: { day: Day; onShop: (id: string) => void }) {
  return (
    <div className="mt-5">
      <p className="text-[19px] font-extrabold text-ink">
        {md(day.date)} {day.weekday}요일
      </p>
      {day.is_shopping_day && day.shopping_id && (
        <button
          type="button"
          onClick={() => onShop(day.shopping_id!)}
          className="mt-2 flex w-full items-center justify-between rounded-2xl bg-orange-50 px-4 py-3 text-left text-[15px] font-bold text-[#C2410C]"
        >
          <span className="flex items-center gap-2">
            <ShoppingCart size={18} /> 장보는 날 · {day.shopping_id}회차
          </span>
          <span className="shrink-0">리스트 →</span>
        </button>
      )}
      <div className="mt-3 space-y-3">
        {day.meals.map((m) => (
          <MealCard key={m.slot} m={m} />
        ))}
      </div>
    </div>
  )
}

function MealCard({ m }: { m: Meal }) {
  if (m.is_dining_out)
    return (
      <article className="rounded-2xl bg-bg px-4 py-4">
        <p className="text-[13px] font-bold text-cap">{m.slot}</p>
        <p className="mt-0.5 text-[17px] font-extrabold text-ink">🍽️ 외식하는 날</p>
        <p className="mt-1 text-[14px] text-sub">일요일 저녁은 쉬어 가요. 예산 안에 외식 1끼가 들어 있어요.</p>
      </article>
    )
  return (
    <article className="rounded-2xl border border-line px-4 py-4">
      <p className="flex items-center gap-2 text-[13px] font-bold text-cap">
        <span>{m.slot}</span>
        {m.category && <span className="rounded-full bg-bg px-2 py-0.5">{m.category}</span>}
        {m.protein_g ? <span className="text-brand">단백질 {m.protein_g}g</span> : null}
      </p>
      <p className="mt-1 text-[18px] font-extrabold leading-snug text-ink">{m.title}</p>
      {m.protein_note && <p className="mt-0.5 text-[12px] text-cap">{m.protein_note}</p>}

      {m.ingredients?.length ? (
        <div className="mt-3 space-y-1.5">
          <p className="text-[14px] font-extrabold text-ink">재료 (2.5인분)</p>
          {m.ingredients.map((g) => (
            <p key={g.name} className="rounded-xl bg-bg px-3 py-2 text-[14px] leading-relaxed text-sub">
              <b className="text-ink">{g.name}</b> · {g.items}
            </p>
          ))}
        </div>
      ) : null}

      {m.steps?.length ? (
        <div className="mt-3">
          <p className="text-[14px] font-extrabold text-ink">만드는 순서</p>
          <ol className="mt-1.5 space-y-2">
            {m.steps.map((s) => (
              <li key={s.order} className="flex gap-2.5 text-[14px] leading-relaxed text-sub">
                <span className="w-[42px] shrink-0 rounded-lg bg-ink py-0.5 text-center text-[12px] font-bold text-white">
                  {s.time}
                </span>
                <span>
                  <Rich text={s.text} />
                </span>
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      {m.baby_tip && (
        <p className="mt-3 rounded-xl bg-[#F2F7FF] px-3 py-2.5 text-[14px] leading-relaxed text-ink">
          👶 <Rich text={m.baby_tip} />
        </p>
      )}
    </article>
  )
}

function useChecked(key: string) {
  const [v, setV] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, boolean>
    } catch {
      return {}
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(v))
    } catch {
      // 사생활 보호 모드 — 저장만 안 될 뿐
    }
  }, [key, v])
  return [v, setV] as const
}

function ShopList({ shopping, id, onPick }: { shopping: Shop[]; id: string; onPick: (id: string) => void }) {
  const s = shopping.find((x) => x.id === id) ?? shopping[0]
  const [checked, setChecked] = useChecked('meals:2026-12:shop')
  const toggle = (k: string) => setChecked({ ...checked, [k]: !checked[k] })
  return (
    <div>
      <div className="grid grid-cols-4 gap-1.5">
        {shopping.map((x) => (
          <button
            key={x.id}
            type="button"
            onClick={() => onPick(x.id)}
            aria-pressed={x.id === s.id}
            className={`rounded-xl py-2 text-center ${x.id === s.id ? 'bg-ink text-white' : 'bg-bg text-ink'}`}
          >
            <span className="block text-[15px] font-extrabold">{x.id}</span>
            <span className={`block text-[11px] ${x.id === s.id ? 'text-white/70' : 'text-cap'}`}>
              {md(x.date)} {x.weekday}
            </span>
          </button>
        ))}
      </div>

      <div className="mt-4 rounded-2xl bg-orange-50 px-4 py-3.5">
        <p className="text-[18px] font-extrabold text-ink">
          {s.id}회차 · {md(s.date)} {s.weekday}요일
        </p>
        <p className="mt-0.5 text-[14px] text-sub">
          {s.covers} · 장보기 {won(s.total)} + 과일 {won(s.fruitTotal)}
        </p>
      </div>

      <p className="mt-3 rounded-xl border border-[#FFD66B] bg-[#FFF8E1] px-4 py-3 text-[13px] font-semibold leading-relaxed text-ink">
        {DISCLOSURE}
      </p>

      <Items title="장보기" list={s.items} total={s.total} sid={s.id} checked={checked} toggle={toggle} />
      <Items title="제철 과일" list={s.fruits} total={s.fruitTotal} sid={`${s.id}f`} checked={checked} toggle={toggle} />

      {s.savingTip && (
        <p className="mt-3 rounded-xl bg-bg px-4 py-3 text-[14px] leading-relaxed text-sub">
          <b className="text-ink">줄일 수 있는 것</b> · <Rich text={s.savingTip} />
        </p>
      )}
      <p className="mt-2 text-[12px] text-cap">
        값은 동네 마트 예상가예요. 「쿠팡에서 보기」는 그 품목의 쿠팡 검색 결과로 가요.
      </p>
    </div>
  )
}

function Items({
  title,
  list,
  total,
  sid,
  checked,
  toggle,
}: {
  title: string
  list: Shop['items']
  total: number
  sid: string
  checked: Record<string, boolean>
  toggle: (k: string) => void
}) {
  return (
    <div className="mt-4">
      <p className="flex items-baseline justify-between text-[15px] font-extrabold text-ink">
        {title}
        <span className="text-[14px] text-brand">{won(total)}</span>
      </p>
      <ul className="mt-1.5 divide-y divide-line rounded-2xl border border-line">
        {list.map((it) => {
          const k = `${sid}:${it.name}`
          const on = !!checked[k]
          return (
            <li key={it.name} className="flex items-center gap-2.5 px-3 py-2.5">
              <button
                type="button"
                onClick={() => toggle(k)}
                aria-pressed={on}
                aria-label={`${it.name} 샀어요`}
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 text-[14px] font-black ${
                  on ? 'border-brand bg-brand text-white' : 'border-cap bg-white text-transparent'
                }`}
              >
                ✓
              </button>
              <span className={`min-w-0 flex-1 ${on ? 'text-cap line-through' : ''}`}>
                <span className="block text-[15px] font-bold text-ink">{it.name}</span>
                <span className="block text-[12px] text-cap">
                  {it.qty} · {won(it.price)}
                </span>
              </span>
              <a
                href={it.link}
                target="_blank"
                rel="noopener noreferrer sponsored"
                className="shrink-0 rounded-lg bg-brand px-2.5 py-2 text-[12px] font-bold text-white active:bg-brand-dark"
              >
                쿠팡에서 보기
              </a>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
