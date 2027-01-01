import { COUPANG_DISCLOSURE as DISCLOSURE } from '../lib/shareOffers'
import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronDown, ChevronRight, ChevronUp, Minus, Plus, ShoppingCart, X } from 'lucide-react'
import ShareArticle, { ShareHero, ShareSection } from '../components/ShareArticle'
import data from '../lib/mealCalendar-2026-12.json'
import { EXCLUDE_CHIPS, portionsOf, type MealSettings } from '../lib/mealPlan'
import { BASE_PORTIONS, excludedIn, scalePrice, scaleQty } from '../lib/mealScale'
import { mealsOver } from '../lib/mealsEnd'
import { useMealSettings } from './recipes/useMealSettings'

/**
 * 12월 식단 달력 (2026-11-30) — moabuli.com/meals, 로그인 없이 열리는 공개 페이지.
 * 원고: 노션 받은함 「12월 식단 달력 모아불리 구현 요청」(피클, meal-calendar-2026-12.json).
 * 메뉴·재료·값은 원고 그대로, 아이 별명만 '아기'로 바꿨다. 쿠팡 링크는 품목 검색 결과로 가는 파트너스 딥링크(11-30).
 * 장보기 체크는 그 폰에만 남는다(localStorage).
 *
 * 2026-12-06 결영: 「이번 주 집밥」(/recipes 플래너)을 없애고 여기로 합쳤다 — 우리집 기준(어른·아이·한 번 장볼 때·
 * 못 먹는 재료)을 넣으면 재료 양·장보기 값이 우리집 인분대로 바뀌고, 못 먹는 재료가 든 품목·끼니를 알려 준다.
 * 기준은 레시피 화면과 같이 쓴다(이 폰 + 로그인한 집이면 households.meal_plan).
 */

/** 이 화면에서 쓰는 우리집 기준 — 원고 대비 배수와 못 먹는 재료 */
interface House {
  f: number
  portions: number
  exclude: string[]
  kids: number
}

type Day = (typeof data.days)[number]
type Meal = Day['meals'][number]
type Shop = (typeof data.shopping)[number]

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
  const navigate = useNavigate()
  const { settings, setSettings, shared, ledger } = useMealSettings()
  const portions = portionsOf(settings)
  const house: House = {
    f: portions / BASE_PORTIONS,
    portions,
    exclude: settings.exclude,
    kids: settings.kids,
  }
  const [params] = useSearchParams()
  const [editing, setEditing] = useState(() => params.has('setup'))
  const [tab, setTab] = useState<'cal' | 'shop'>('cal')
  const [sel, setSel] = useState(() => (days.some((d) => d.date === today) ? today : days[0].date))
  const [shopId, setShopId] = useState(
    () => days.find((d) => d.date === sel)?.shopping_id ?? shopping[0].id,
  )
  const day = days.find((d) => d.date === sel) ?? days[0]
  // 오늘 날짜 따라 지난 회차는 맨 아래로 (2026-12-07 결영: "최신 정보 위로, 앞으로도 날짜 따라서 옮겨")
  const shopOrder = byToday(shopping, tripEnds(days), today)

  // 장보기 띠·버튼을 누르면 그 회차 리스트로 가고 탭 자리까지 올린다 (2026-12-07 B안)
  const [shopJump, setShopJump] = useState(0)
  useEffect(() => {
    if (shopJump)
      document.getElementById('meal-tabs')?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
  }, [shopJump])
  const openShop = (id: string) => {
    setShopId(id)
    setTab('shop')
    setShopJump((n) => n + 1)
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
          kicker="모아불리 · 집밥 식단 달력"
          title={<>🗓️ {meta.title}</>}
          lead={meta.subtitle}
          viewsOnly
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
      {mealsOver(Date.now()) && (
        <p className="rounded-2xl bg-bg px-4 py-3 text-[13.5px] leading-relaxed text-sub">
          이 식단은 <b className="text-ink">12월 27일에 끝났어요.</b> 레시피와 장보기 목록은 그대로
          볼 수 있어요.
        </p>
      )}
      {editing ? (
        <HouseEditor
          initial={settings}
          note={
            ledger.linked
              ? shared
                ? '우리집 가계부에 저장돼 배우자 폰에서도 같아요'
                : '지금은 이 폰에 저장돼요'
              : '이 폰에 저장돼요'
          }
          onSave={(s) => {
            setSettings(s)
            setEditing(false)
          }}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <HouseBar s={settings} portions={portions} onEdit={() => setEditing(true)} />
      )}

      <div id="meal-tabs" className="scroll-mt-[100px]" />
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
              tab === k ? 'bg-[#1C2A47] text-white' : 'bg-bg text-sub'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'cal' ? (
        <ShareSection no={1} title="달력">
          {/* 폰: 7칸 달력은 메뉴가 잘려서 주마다 한 줄씩 (2026-12-02 결영: "가독성 높여줘") */}
          <div className="-mx-2.5 lg:hidden" role="group" aria-label="주별 식단">
            <WeekList
              days={days}
              shopping={shopping}
              sel={sel}
              today={today}
              onPick={pick}
              onShop={openShop}
              house={house}
            />
          </div>
          <div className="hidden lg:block" role="group" aria-label="달력">
            <Calendar days={days} sel={sel} today={today} onPick={pick} />
            <DayDetail day={day} onShop={openShop} house={house} />
          </div>
        </ShareSection>
      ) : (
        <ShareSection no={1} title="장보기 리스트">
          <ShopList
            shopping={shopOrder}
            meals={tripMeals(days, shopId)}
            id={shopId}
            onPick={setShopId}
            house={house}
            tripBudget={settings.tripBudget}
          />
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
            4주 장보기 {won(meta.grand_total.shopping_won)} + 제철 과일{' '}
            {won(meta.grand_total.fruit_won)}
            {house.f !== 1 &&
              ` (우리집 ${house.portions}인분이면 약 ${won(scalePrice(meta.grand_total.shopping_won, house.f))} + ${won(scalePrice(meta.grand_total.fruit_won, house.f))})`}
          </span>
        </Box>
        <Box title="단백질">
          <Rich text={meta.protein_daily_note} />
        </Box>
        <Box title="🎄 성탄절">
          <Rich text={meta.christmas_note.replace(/^🎄\s*/, '')} />
        </Box>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {(
            [
              ['레시피 121가지', '/recipes/all'],
              ['제철 달력', '/recipes/season'],
            ] as const
          ).map(([label, to]) => (
            <button
              key={to}
              type="button"
              onClick={() => {
                navigate(to)
                window.scrollTo(0, 0)
              }}
              className="rounded-2xl border border-line py-3 text-[15px] font-bold text-ink"
            >
              {label} →
            </button>
          ))}
        </div>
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

const manWon = (n: number) => `${Math.round(n / 1000) / 10}만원`

/** 우리집 기준 한 줄 — 누르면 바꾸기 */
function HouseBar({
  s,
  portions,
  onEdit,
}: {
  s: MealSettings
  portions: number
  onEdit: () => void
}) {
  return (
    <button
      type="button"
      onClick={onEdit}
      aria-label="우리집 기준 바꾸기"
      className="mb-3 flex w-full items-center gap-3 rounded-2xl border border-line px-4 py-3 text-left"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-bold" style={{ color: GOLD }}>
          우리집 기준
        </span>
        <span className="mt-0.5 block text-[15px] font-bold text-ink">
          {portions}인분 · 어른 {s.adults}
          {s.kids ? ` · 아이 ${s.kids}` : ''} · 한 번 장볼 때 {manWon(s.tripBudget)}
        </span>
        {s.exclude.length > 0 && (
          <span className="mt-0.5 block text-[12.5px] text-cap">
            못 먹는 것 {s.exclude.join(', ')}
          </span>
        )}
      </span>
      <span
        className="shrink-0 rounded-xl px-3 py-2 text-[13px] font-bold text-white"
        style={{ background: NAVY }}
      >
        바꾸기
      </span>
    </button>
  )
}

function HouseEditor({
  initial,
  note,
  onSave,
  onCancel,
}: {
  initial: MealSettings
  note: string
  onSave: (s: MealSettings) => void
  onCancel: () => void
}) {
  const [s, set] = useState(initial)
  const [typed, setTyped] = useState('')
  const patch = (x: Partial<MealSettings>) => set({ ...s, ...x })
  const toggle = (w: string) =>
    patch({ exclude: s.exclude.includes(w) ? s.exclude.filter((x) => x !== w) : [...s.exclude, w] })
  const addTyped = () => {
    const w = typed.trim()
    if (w && !s.exclude.includes(w)) patch({ exclude: [...s.exclude, w] })
    setTyped('')
  }
  return (
    <div
      className="mb-3 rounded-2xl px-4 py-4"
      style={{ background: IVORY }}
      role="group"
      aria-label="우리집 기준"
    >
      <p className="text-[17px] font-extrabold text-ink">우리집 기준</p>
      <p className="mt-0.5 text-[13px] text-sub">
        메뉴는 그대로, 재료 양과 장보기 값이 우리집 인분대로 바뀌어요.
      </p>
      <StepRow label="어른">
        <Stepper
          value={s.adults}
          min={1}
          max={6}
          onChange={(v) => patch({ adults: v })}
          what="어른"
        />
      </StepRow>
      <StepRow label="아이" hint="아이 1명은 반 인분">
        <Stepper value={s.kids} min={0} max={4} onChange={(v) => patch({ kids: v })} what="아이" />
      </StepRow>
      <StepRow label="한 번 장볼 때">
        <Stepper
          value={s.tripBudget}
          min={10_000}
          max={300_000}
          step={5_000}
          onChange={(v) => patch({ tripBudget: v })}
          what="장보기 예산"
        />
      </StepRow>
      <div className="border-t border-black/10 pt-3">
        <p className="text-[15px] font-bold text-ink">못 먹는 재료</p>
        <p className="text-[12px] text-cap">장보기에서 빼고, 들어간 끼니에 표시해요</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {[...new Set([...EXCLUDE_CHIPS, ...s.exclude])].map((w) => {
            const on = s.exclude.includes(w)
            return (
              <button
                key={w}
                type="button"
                onClick={() => toggle(w)}
                aria-pressed={on}
                className={`flex items-center gap-1 rounded-full border px-3 py-1.5 text-[14px] font-bold ${
                  on ? 'border-danger bg-red-50 text-danger' : 'border-line bg-white text-sub'
                }`}
              >
                {on && <X size={13} />}
                {w}
              </button>
            )
          })}
        </div>
        <div className="mt-2 flex gap-2">
          <input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addTyped()}
            placeholder="직접 쓰기 (예: 가지)"
            aria-label="못 먹는 재료 직접 쓰기"
            className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-white px-3 text-[14px]"
          />
          <button
            type="button"
            onClick={addTyped}
            className="rounded-xl border border-line bg-white px-4 text-[14px] font-bold text-sub"
          >
            빼기
          </button>
        </div>
      </div>
      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-xl bg-white px-4 py-3 text-[15px] font-bold text-sub"
        >
          닫기
        </button>
        <button
          type="button"
          onClick={() => onSave(s)}
          className="flex-1 rounded-xl py-3 text-[15px] font-bold text-white"
          style={{ background: NAVY }}
        >
          이 기준으로 보기
        </button>
      </div>
      <p className="mt-2 text-center text-[12px] text-cap">{note}</p>
    </div>
  )
}

function StepRow({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-black/10 py-3 first-of-type:border-t-0">
      <span>
        <span className="block text-[15px] font-bold text-ink">{label}</span>
        {hint && <span className="block text-[12px] text-cap">{hint}</span>}
      </span>
      {children}
    </div>
  )
}

function Stepper({
  value,
  min,
  max,
  step = 1,
  onChange,
  what,
}: {
  value: number
  min: number
  max: number
  step?: number
  onChange: (v: number) => void
  what: string
}) {
  const text = step >= 1000 ? manWon(value) : `${value}명`
  return (
    <span className="flex shrink-0 items-center gap-2">
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - step))}
        aria-label={`${what} 줄이기`}
        className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-ink"
      >
        <Minus size={16} />
      </button>
      <span className="min-w-[58px] text-center text-[16px] font-extrabold text-ink">{text}</span>
      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + step))}
        aria-label={`${what} 늘리기`}
        className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-ink"
      >
        <Plus size={16} />
      </button>
    </span>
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
                  on ? 'bg-[#1C2A47] text-white' : d.is_shopping_day ? 'bg-[#F3EEE6]' : 'bg-bg'
                } ${d.date === today && !on ? 'ring-2 ring-[#1C2A47]' : ''}`}
              >
                <span
                  className={`text-[15px] font-extrabold ${!on && d.weekday === '일' ? 'text-[#E5484D]' : ''}`}
                >
                  {Number(d.date.slice(8, 10))}
                </span>
                {d.is_shopping_day && (
                  <span
                    className={`mt-0.5 rounded-full px-1.5 text-[10px] font-extrabold ${
                      on ? 'bg-[#F3EEE6] text-[#1C2A47]' : 'bg-[#8A6A3D] text-white'
                    }`}
                  >
                    장보기
                  </span>
                )}
                <span
                  className={`mt-auto line-clamp-2 w-full overflow-hidden break-all text-[10px] leading-tight ${on ? 'text-white/80' : 'text-cap'}`}
                >
                  {first ? (first.title.split(' · ')[1] ?? first.title) : ''}
                  {out ? (first ? ' · 외식' : '외식') : ''}
                </span>
              </button>
            )
          })}
        </div>
      ))}
      <p className="mt-2 flex items-center gap-2 text-[12px] text-cap">
        <span className="inline-block h-3 w-3 rounded bg-[#F3EEE6] ring-1 ring-[#8A6A3D]/40" />{' '}
        장보는 날(월·목 15:30) · 날짜를 누르면 그날 식단과 레시피가 나와요
      </p>
    </div>
  )
}

// 남색·아이보리 (돈 공부·상담과 같은 색, 2026-12-02)
const NAVY = '#1C2A47'
const IVORY = '#F3EEE6'
const GOLD = '#8A6A3D'

/** "배추된장국 · 돼지간장불고기 · 시금치나물" → 메인(가운데)과 나머지 */
function dishes(d: Day): { main: string; rest: string } {
  const home = d.meals.filter((m) => !m.is_dining_out)
  const out = d.meals.some((m) => m.is_dining_out)
  if (!home.length) return { main: '외식', rest: '' }
  const parts = home[0].title.split(' · ')
  const main = parts[1] ?? parts[0]
  const others = [
    ...parts.filter((p) => p !== main),
    ...home.slice(1).map((m) => `${m.slot} ${m.title.split(' · ')[1] ?? m.title}`),
  ]
  if (out) others.push('외식 한 끼')
  return { main, rest: others.join(' · ') }
}

/** 그 끼니(또는 그날)에 든 못 먹는 재료 */
const mealOut = (m: Meal, exclude: string[]) =>
  exclude.length
    ? excludedIn([m.title, ...(m.ingredients ?? []).map((g) => g.items)].join(' '), exclude)
    : []
const dayOut = (d: Day, exclude: string[]) => [
  ...new Set(d.meals.flatMap((m) => mealOut(m, exclude))),
]

/** 우리집 인분대로 양·값을 바꾸고, 못 먹는 재료는 out */
const lines = (list: Shop['items'], house: House): Line[] =>
  list.map((it) => ({
    ...it,
    qty: scaleQty(it.qty, house.f),
    price: scalePrice(it.price, house.f),
    out: excludedIn(it.name, house.exclude).length > 0,
  }))
const sumOf = (l: Line[]) => l.reduce((a, x) => a + (x.out ? 0 : x.price), 0)

/** 날짜마다 그날을 덮는 장보기 회차 — 그날 이전 가장 가까운 장보는 날 (없으면 '') */
function tripIds(days: Day[]): Map<string, string> {
  const m = new Map<string, string>()
  let cur = ''
  for (const d of days) {
    if (d.is_shopping_day && d.shopping_id) cur = d.shopping_id
    m.set(d.date, cur)
  }
  return m
}

/** 회차마다 마지막 날 */
function tripEnds(days: Day[]): Map<string, string> {
  const end = new Map<string, string>()
  for (const [date, id] of tripIds(days)) if (id) end.set(id, date)
  return end
}

/** 오늘 날짜 따라 — 다 지난 것(마지막 날 < 오늘)은 맨 아래로, 나머지는 순서 그대로 */
function byToday<T extends { id: string }>(
  list: T[],
  end: Map<string, string>,
  today: string,
): T[] {
  const past = (x: T) => (end.get(x.id) ?? '9999') < today
  return [...list.filter((x) => !past(x)), ...list.filter(past)]
}

/** 그 장보기로 만드는 끼니 — "월 돼지간장불고기", "토 점심 김밥" (외식은 뺀다) */
function tripMeals(days: Day[], id: string): string[] {
  const of = tripIds(days)
  return days
    .filter((d) => of.get(d.date) === id)
    .flatMap((d) =>
      d.meals
        .filter((m) => !m.is_dining_out)
        .map(
          (m) =>
            `${d.weekday}${m.slot === '저녁' ? '' : ` ${m.slot}`} ${m.title.split(' · ')[1] ?? m.title}`,
        ),
    )
}

/**
 * 폰 달력 — 주마다 날짜 한 줄: 날짜·요일 / 메인 반찬(크게) + 국·반찬 / 장보기.
 * 누른 날은 바로 아래에 그날 식단·레시피가 펼쳐진다.
 */
function WeekList({
  days,
  shopping,
  sel,
  today,
  onPick,
  onShop,
  house,
}: {
  days: Day[]
  shopping: Shop[]
  sel: string
  today: string
  onPick: (d: Day) => void
  onShop: (id: string) => void
  house: House
}) {
  // 누른 날 줄을 화면 맨 위로 (2026-12-06 결영: "그날 거를 누르면 화면을 올려야 되는 불편함")
  // — 위에 펼쳐 둔 날이 접히면 누른 줄이 화면 위로 밀려 레시피 끝부분만 보였다.
  const [jump, setJump] = useState<{ date: string } | null>(null)
  useEffect(() => {
    if (!jump) return
    document
      .getElementById(`day-${jump.date}`)
      ?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
  }, [jump])

  // 2026-12-07 결영 B안: 장보는 날마다 남색 띠, 그 아래에 그 장보기로 만드는 끼니를 한 카드로 묶는다.
  // 주차는 장보기 회차(1-1·1-2 → 1주차)로 — 목요일 장보기가 일요일까지 덮어서 일요일부터 끊으면 갈라진다.
  const of = tripIds(days)
  const groups: { shop?: Shop; days: Day[] }[] = []
  for (const d of days) {
    const id = of.get(d.date) ?? ''
    const last = groups[groups.length - 1]
    if (last && (last.shop?.id ?? '') === id) last.days.push(d)
    else groups.push({ shop: shopping.find((s) => s.id === id), days: [d] })
  }
  const all: { no: string; groups: typeof groups }[] = []
  for (const g of groups) {
    const no = g.shop ? g.shop.id.split('-')[0] : '0'
    const last = all[all.length - 1]
    if (last && last.no === no) last.groups.push(g)
    else all.push({ no, groups: [g] })
  }
  // 이번 주가 맨 위, 다 지난 주는 맨 아래로 — 날짜가 바뀌면 저절로 옮겨진다 (2026-12-07 결영)
  const lastDay = (w: (typeof all)[number]) => {
    const ds = w.groups[w.groups.length - 1].days
    return ds[ds.length - 1].date
  }
  const isPast = (w: (typeof all)[number]) => lastDay(w) < today
  const weeks = [...all.filter((w) => !isPast(w)), ...all.filter(isPast)]
  return (
    <div className="space-y-5">
      {weeks.map((w) => {
        const ds = w.groups.flatMap((g) => g.days)
        return (
          <div key={ds[0].date}>
            <p className="mb-1.5 px-0.5 text-[13px] font-bold" style={{ color: GOLD }}>
              {w.no === '0' ? '' : `${w.no}주차 · `}
              {md(ds[0].date)} ~ {md(ds[ds.length - 1].date)}
              {isPast(w) && <span className="ml-1.5 font-normal text-cap">지난 식단</span>}
            </p>
            <div className="space-y-2">
              {w.groups.map((g) => (
                <div key={g.days[0].date}>
                  {g.shop && (
                    <ShopBand
                      s={g.shop}
                      total={sumOf(lines(g.shop.items, house))}
                      onShop={onShop}
                    />
                  )}
                  <div
                    className={`overflow-hidden rounded-2xl border border-line ${g.shop ? 'mt-1.5' : ''}`}
                  >
                    {g.days.map((d, j) => (
                      <DayRow
                        key={d.date}
                        d={d}
                        first={j === 0}
                        on={d.date === sel}
                        today={today}
                        house={house}
                        onPick={() => {
                          onPick(d)
                          setJump({ date: d.date })
                        }}
                        onShop={onShop}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** 장보는 날 남색 띠 — 누르면 그 회차 장보기 리스트로 */
function ShopBand({ s, total, onShop }: { s: Shop; total: number; onShop: (id: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => onShop(s.id)}
      aria-label={`${md(s.date)} ${s.weekday} 장보기 리스트 보기 · ${s.covers} · ${won(total)}`}
      className="flex w-full items-center gap-3 rounded-2xl px-3.5 py-3 text-left text-white"
      style={{ background: NAVY }}
    >
      <ShoppingCart size={20} className="shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-bold">
          {md(s.date)} {s.weekday} 장보기
        </span>
        <span className="mt-0.5 block text-[12.5px] text-white/70">
          {s.covers} · {won(total)}
        </span>
      </span>
      <span className="flex shrink-0 items-center text-[13px] font-bold">
        리스트 <ChevronRight size={16} />
      </span>
    </button>
  )
}

/** 폰 목록 날짜 한 줄 — ⌄ 누르면 그날 메뉴가 바로 아래 펼쳐진다 */
function DayRow({
  d,
  first,
  on,
  today,
  house,
  onPick,
  onShop,
}: {
  d: Day
  first: boolean
  on: boolean
  today: string
  house: House
  onPick: () => void
  onShop: (id: string) => void
}) {
  const { main, rest } = dishes(d)
  const out = dayOut(d, house.exclude)
  const Chevron = on ? ChevronUp : ChevronDown
  return (
    <div
      id={`day-${d.date}`}
      // 위에 붙어 있는 자료 나눔 머리(89px)에 가리지 않게
      className={`scroll-mt-[100px] ${first ? '' : 'border-t border-line'}`}
    >
      <button
        type="button"
        onClick={onPick}
        aria-pressed={on}
        aria-expanded={on}
        aria-label={`${md(d.date)} ${d.weekday}요일 ${main}${d.is_shopping_day ? ' 장보는 날' : ''}`}
        className="flex w-full items-center gap-3 px-3.5 py-3 text-left"
        style={on ? { background: IVORY } : undefined}
      >
        <span className="w-9 shrink-0 text-center">
          <span
            className={`block text-[19px] font-extrabold leading-none ${
              d.weekday === '일' ? 'text-[#E5484D]' : 'text-ink'
            }`}
          >
            {Number(d.date.slice(8, 10))}
          </span>
          <span className="mt-1 block text-[11.5px] text-cap">
            {d.date === today ? '오늘' : d.weekday}
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-bold leading-snug text-ink">{main}</span>
          {rest && <span className="mt-0.5 block text-[12.5px] leading-snug text-cap">{rest}</span>}
          {out.length > 0 && (
            <span className="mt-1 inline-block rounded-full bg-red-50 px-2 py-0.5 text-[11.5px] font-bold text-danger">
              {out.join('·')} 들어가요
            </span>
          )}
        </span>
        <Chevron size={20} className="shrink-0 text-cap" aria-hidden />
      </button>
      {on && (
        <div className="px-3.5 pb-2">
          <DayDetail day={d} onShop={onShop} house={house} />
        </div>
      )}
    </div>
  )
}

function DayDetail({
  day,
  onShop,
  house,
}: {
  day: Day
  onShop: (id: string) => void
  house: House
}) {
  return (
    <div className="mt-5">
      <p className="text-[19px] font-extrabold text-ink">
        {md(day.date)} {day.weekday}요일
      </p>
      {day.is_shopping_day && day.shopping_id && (
        <button
          type="button"
          onClick={() => onShop(day.shopping_id!)}
          className="mt-2 flex w-full items-center justify-between rounded-2xl bg-[#F3EEE6] px-4 py-3 text-left text-[15px] font-bold text-[#1C2A47]"
        >
          <span className="flex items-center gap-2">
            <ShoppingCart size={18} /> 장보는 날 · {day.shopping_id}회차
          </span>
          <span className="shrink-0">리스트 →</span>
        </button>
      )}
      <div className="mt-2 divide-y divide-line">
        {day.meals.map((m) => (
          <MealCard key={m.slot} m={m} house={house} />
        ))}
      </div>
    </div>
  )
}

/**
 * 끼니 한 개 (2026-12-07 결영 A안: "폰으로 보기에 레시피 가독성이 넘 떨어져") —
 * 상자를 걷어 글자를 화면 끝까지 쓰고, 순서는 번호+세로 선, 시간은 작게, 본문은 진하게.
 * 재료는 체크하며 꺼내고, 「요리 시작」(B안)을 누르면 한 단계씩 큰 글씨로 본다.
 */
function MealCard({ m, house }: { m: Meal; house: House }) {
  const out = mealOut(m, house.exclude)
  const [got, setGot] = useState<Record<number, boolean>>({})
  const [cooking, setCooking] = useState(false)
  if (m.is_dining_out)
    return (
      <article className="py-4">
        <p className="text-[13px] font-bold text-cap">{m.slot}</p>
        <p className="mt-0.5 text-[17px] font-extrabold text-ink">🍽️ 외식하는 날</p>
        <p className="mt-1 text-[15px] text-sub">
          일요일 저녁은 쉬어 가요. 예산 안에 외식 1끼가 들어 있어요.
        </p>
      </article>
    )
  return (
    <article className="py-4">
      <p className="flex flex-wrap items-center gap-x-1 text-[13px] font-bold text-cap">
        <span>{m.slot}</span>
        {m.category && <span>· {m.category}</span>}
        {m.protein_g ? <span className="text-brand">· 단백질 {m.protein_g}g</span> : null}
      </p>
      <h3 className="mt-0.5 text-[19px] font-extrabold leading-snug text-ink">{m.title}</h3>
      {m.protein_note && <p className="mt-0.5 text-[12.5px] text-cap">{m.protein_note}</p>}
      {out.length > 0 && (
        <p className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-[14px] font-bold text-danger">
          {out.join('·')} 들어간 메뉴예요 — 빼거나 다른 재료로 바꿔 주세요
        </p>
      )}

      {m.ingredients?.length ? (
        <div className="mt-4">
          <p className="text-[16px] font-extrabold text-ink">
            재료{' '}
            <span className="text-[12.5px] font-normal text-cap">
              {house.f === 1 ? '2.5인분' : `우리집 ${house.portions}인분`}
            </span>
          </p>
          <ul className="mt-1">
            {m.ingredients.map((g, i) => (
              <li key={`${i}-${g.name}`}>
                <button
                  type="button"
                  onClick={() => setGot({ ...got, [i]: !got[i] })}
                  aria-pressed={!!got[i]}
                  className="flex w-full gap-2.5 py-1.5 text-left"
                >
                  <span
                    className={`mt-[3px] flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border-2 text-[12px] font-black ${
                      got[i] ? 'border-brand bg-brand text-white' : 'border-cap text-transparent'
                    }`}
                  >
                    ✓
                  </span>
                  <span
                    className={`text-[15.5px] leading-relaxed ${got[i] ? 'text-cap line-through' : 'text-ink'}`}
                  >
                    <b className="font-bold">{g.name}</b> {scaleQty(g.items, house.f)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {house.f !== 1 && (
            <p className="mt-1 text-[12.5px] text-cap">
              원고(2.5인분)의 약 {Math.round(house.f * 10) / 10}배예요. 만드는 순서의 물 양도 그만큼
              늘리거나 줄여요.
            </p>
          )}
        </div>
      ) : null}

      {m.steps?.length ? (
        <div className="mt-4">
          <p className="text-[16px] font-extrabold text-ink">만드는 순서</p>
          <ol className="mt-2">
            {m.steps.map((s, i) => (
              <li key={s.order} className="flex gap-3">
                <span className="flex flex-col items-center">
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-bold text-white"
                    style={{ background: NAVY }}
                  >
                    {i + 1}
                  </span>
                  {i < m.steps!.length - 1 && <span className="my-1 w-0.5 flex-1 bg-line" />}
                </span>
                <span className="min-w-0 flex-1 pb-4">
                  <span className="block text-[12.5px] font-bold" style={{ color: GOLD }}>
                    {s.time}
                  </span>
                  <span className="block text-[15.5px] leading-relaxed text-ink">
                    <Rich text={s.text} />
                  </span>
                </span>
              </li>
            ))}
          </ol>
          <button
            type="button"
            onClick={() => setCooking(true)}
            className="w-full rounded-xl py-3.5 text-[16px] font-bold text-white"
            style={{ background: NAVY }}
          >
            요리 시작 · 한 단계씩 크게 보기
          </button>
        </div>
      ) : null}

      {m.baby_tip && house.kids > 0 && (
        <p className="mt-3 rounded-xl bg-[#F2F7FF] px-3 py-2.5 text-[15px] leading-relaxed text-ink">
          👶 <Rich text={m.baby_tip} />
        </p>
      )}
      {cooking && m.steps?.length ? (
        <CookMode title={m.title} steps={m.steps} onClose={() => setCooking(false)} />
      ) : null}
    </article>
  )
}

/** 첫 문장과 나머지 — "**" 굵게 표시 안에서는 자르지 않는다 */
function firstSentence(text: string): [string, string] {
  let bold = false
  for (let i = 0; i < text.length - 1; i++) {
    if (text.startsWith('**', i)) {
      bold = !bold
      i++
      continue
    }
    if (!bold && text[i] === '.' && text[i + 1] === ' ')
      return [text.slice(0, i + 1), text.slice(i + 2)]
  }
  return [text, '']
}

/**
 * 요리 모드 (2026-12-07 결영 B안) — 한 화면에 한 단계, 큰 글씨, 큰 버튼.
 * 요리하는 동안 화면이 꺼지지 않게 잡아 둔다(되는 폰만).
 */
function CookMode({
  title,
  steps,
  onClose,
}: {
  title: string
  steps: NonNullable<Meal['steps']>
  onClose: () => void
}) {
  const [i, setI] = useState(0)
  useEffect(() => {
    let lock: { release: () => Promise<void> } | undefined
    const wl = (
      navigator as Navigator & {
        wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> }
      }
    ).wakeLock
    wl?.request('screen')
      .then((l) => (lock = l))
      .catch(() => {})
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
      lock?.release().catch(() => {})
    }
  }, [])
  const s = steps[i]
  const [head, rest] = firstSentence(s.text)
  const last = i === steps.length - 1
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${title} 요리 모드`}
      className="fixed inset-0 z-50 flex flex-col bg-white px-5 pb-6 pt-5"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 truncate text-[14px] font-bold text-cap">{title}</p>
        <button
          type="button"
          onClick={onClose}
          aria-label="요리 모드 닫기"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-bg text-ink"
        >
          <X size={20} />
        </button>
      </div>
      <div className="mt-2 flex items-center gap-3">
        <div className="h-1.5 flex-1 rounded-full bg-bg">
          <div
            className="h-1.5 rounded-full"
            style={{ width: `${((i + 1) / steps.length) * 100}%`, background: NAVY }}
          />
        </div>
        <span className="text-[13px] font-bold text-cap">
          {i + 1} / {steps.length}
        </span>
      </div>
      <div className="mt-8 min-h-0 flex-1 overflow-y-auto">
        <p className="text-[15px] font-bold" style={{ color: GOLD }}>
          {s.time}째
        </p>
        <p className="mt-2 text-[24px] font-extrabold leading-snug text-ink">
          <Rich text={head} />
        </p>
        {rest && (
          <p className="mt-3 text-[19px] leading-relaxed text-[#333D4B]">
            <Rich text={rest} />
          </p>
        )}
      </div>
      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={() => setI(i - 1)}
          disabled={i === 0}
          className="flex-1 rounded-2xl border border-line py-4 text-[17px] font-bold text-ink disabled:opacity-40"
        >
          이전
        </button>
        <button
          type="button"
          onClick={() => (last ? onClose() : setI(i + 1))}
          className="flex-[2] rounded-2xl py-4 text-[17px] font-bold text-white"
          style={{ background: NAVY }}
        >
          {last ? '다 했어요' : '다음 단계'}
        </button>
      </div>
    </div>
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

function ShopList({
  shopping,
  meals,
  id,
  onPick,
  house,
  tripBudget,
}: {
  shopping: Shop[]
  /** 이 장보기로 만드는 끼니 */
  meals: string[]
  id: string
  onPick: (id: string) => void
  house: House
  tripBudget: number
}) {
  const s = shopping.find((x) => x.id === id) ?? shopping[0]
  const [checked, setChecked] = useChecked('meals:2026-12:shop')
  const toggle = (k: string) => setChecked({ ...checked, [k]: !checked[k] })
  // 우리집 인분대로 양·값을 바꾸고, 못 먹는 재료는 빼고 합친다
  const items = lines(s.items, house)
  const fruits = lines(s.fruits, house)
  const total = sumOf(items)
  const fruitTotal = sumOf(fruits)
  const left = tripBudget - total
  return (
    <div>
      <div className="grid grid-cols-4 gap-1.5">
        {shopping.map((x) => (
          <button
            key={x.id}
            type="button"
            onClick={() => onPick(x.id)}
            aria-pressed={x.id === s.id}
            className={`rounded-xl py-2 text-center ${x.id === s.id ? 'bg-[#1C2A47] text-white' : 'bg-bg text-ink'}`}
          >
            <span className="block text-[15px] font-extrabold">{x.id}</span>
            <span className={`block text-[11px] ${x.id === s.id ? 'text-white/70' : 'text-cap'}`}>
              {md(x.date)} {x.weekday}
            </span>
          </button>
        ))}
      </div>

      <div className="mt-4 rounded-2xl bg-[#F3EEE6] px-4 py-3.5">
        <p className="text-[13px] font-bold" style={{ color: GOLD }}>
          {s.id}회차 · {md(s.date)} {s.weekday}요일 장보기
        </p>
        {/* 다안(2026-12-07): 이 장보기로 무엇을 만드는지 맨 위에 */}
        <p className="mt-1 text-[16px] font-extrabold leading-snug" style={{ color: NAVY }}>
          {meals.join(' · ')}
        </p>
        <p className="mt-0.5 text-[12.5px] font-bold" style={{ color: GOLD }}>
          이 장보기로 만드는 {meals.length}끼
        </p>
        <p className="mt-2 text-[14px] text-sub">
          {s.covers}
          {house.f !== 1 && ` · 우리집 ${house.portions}인분`} · 장보기 {won(total)} + 과일{' '}
          {won(fruitTotal)}
        </p>
        <p
          className={`mt-1.5 text-[14px] font-bold ${left >= 0 ? 'text-[#1C2A47]' : 'text-danger'}`}
        >
          한 번 장볼 때 {won(tripBudget)}(과일 빼고) →{' '}
          {left >= 0 ? `${won(left)} 남아요` : `${won(-left)} 넘어요`}
        </p>
      </div>

      <p className="mt-3 rounded-xl border border-[#FFD66B] bg-[#FFF8E1] px-4 py-3 text-[13px] font-semibold leading-relaxed text-ink">
        {DISCLOSURE}
      </p>

      <Items
        title="장보기"
        list={items}
        total={total}
        sid={s.id}
        checked={checked}
        toggle={toggle}
      />
      <Items
        title="제철 과일"
        list={fruits}
        total={fruitTotal}
        sid={`${s.id}f`}
        checked={checked}
        toggle={toggle}
      />

      {s.savingTip && (
        <p className="mt-3 rounded-xl bg-bg px-4 py-3 text-[14px] leading-relaxed text-sub">
          <b className="text-ink">줄일 수 있는 것</b> · <Rich text={s.savingTip} />
        </p>
      )}
      <p className="mt-2 text-[12px] text-cap">
        값은 동네 마트 예상가예요. 「쿠팡」을 누르면 그 품목의 쿠팡 검색 결과로 가요.
      </p>
    </div>
  )
}

/** 장보기 한 줄 — 우리집 양·값, 못 먹는 재료면 out */
type Line = Shop['items'][number] & { out: boolean }

function Items({
  title,
  list,
  total,
  sid,
  checked,
  toggle,
}: {
  title: string
  list: Line[]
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
          if (it.out)
            return (
              <li key={it.name} className="flex items-center gap-2.5 px-3 py-2.5">
                <span className="rounded-md bg-red-50 px-1.5 py-0.5 text-[12px] font-bold text-danger">
                  빼요
                </span>
                <span className="min-w-0 flex-1 text-cap line-through">
                  <span className="block text-[15px] font-bold">{it.name}</span>
                  <span className="block text-[12px]">못 먹는 재료라 합계에서 뺐어요</span>
                </span>
              </li>
            )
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
                aria-label="쿠팡에서 보기"
                className="shrink-0 rounded-lg border border-line px-2.5 py-1.5 text-[12px] font-bold text-sub active:bg-bg"
              >
                쿠팡
              </a>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
