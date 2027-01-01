import { AlertCircle, ChevronDown } from 'lucide-react'

/**
 * 연말정산 계산기 아래 안내 — 예전 연말정산 카드 자료를 계산기 화면 하나로 합침 (2026-12-14 결영).
 * 계산기 바로 아래: 이럴 땐 정답이 바뀌어요 (툰 예시 다시 계산은 12-14 결영 요청으로 뺌)
 * 맨 아래 접이식: 먼저 알아 둘 규칙 · 낱말 풀이
 * 2026년에 쓴 돈(2027년 1월 연말정산) 기준.
 */

const WHEN_CHANGES = [
  {
    label: '낼 세금이 없을 때',
    text: '육아휴직 등으로 올해 낼 세금이 거의 없는 쪽은 공제를 받아도 돌려받을 게 없어요. 그땐 다른 쪽으로 몰아요.',
  },
  {
    label: '세율이 다를 때',
    text: '둘 다 문턱을 넘었으면 세율 구간이 높은 쪽(보통 연봉 높은 쪽)으로 쓰는 게 더 많이 돌려받아요.',
  },
  {
    label: '병원비가 적을 때',
    text: '의료비 같은 특별세액공제를 받으면 표준세액공제 13만 원을 못 받아요. 보험료 공제 등이 없고 병원비만 조금이면 오히려 손해일 수 있어요.',
  },
  {
    label: '부양가족',
    text: '아이·부모님 기본공제는 보통 세율 높은 쪽에 올려요. 아이를 올린 쪽만 카드 공제 한도가 늘어나요.',
  },
]

const BASICS = [
  {
    label: '각자 계산',
    text: '부부 카드값은 합쳐지지 않아요. 카드 명의자 기준으로 남편 따로, 아내 따로 공제돼요.',
  },
  {
    label: '25% 문턱',
    text: '총급여의 25%를 넘게 쓴 돈부터 공제가 시작돼요. 연봉 5천이면 1,250만 원, 3천이면 750만 원까지는 공제가 0원이에요.',
  },
  {
    label: '공제율',
    text: '문턱을 넘은 돈 중 신용카드는 15%, 체크카드·현금영수증은 30%, 전통시장은 40%가 공제돼요. 대중교통 40%는 2026년에 쓴 돈까지고, 2027년부터는 신용카드 15%·체크카드 30%예요.',
  },
  {
    label: '한도',
    text: '총급여 7천만 원 이하는 300만 원, 넘으면 250만 원까지. 2026년 사용분부터는 기본공제로 올린 자녀 1명당 50만 원(7천 초과는 25만 원)씩, 2명까지 늘어나요. 12월 31일까지 결제한 금액만 올해 공제에 들어가요.',
  },
  {
    label: '의료비',
    text: '총급여의 3%를 넘게 쓴 병원비부터 15% 세액공제. 맞벌이는 배우자 병원비도 실제로 낸 사람이 공제받을 수 있어요(실손보험으로 받은 돈은 빠져요).',
  },
]

const WORDS = [
  { word: '총급여', mean: '세전 연봉에서 식대 같은 비과세 돈을 뺀 금액' },
  { word: '소득공제', mean: '세금을 매기는 소득을 줄여 주는 것 (카드 공제)' },
  { word: '세액공제', mean: '다 계산한 세금에서 바로 빼 주는 것 (의료비 공제)' },
  { word: '결정세액', mean: '올해 최종으로 내야 하는 세금. 이미 낸 돈보다 적으면 돌려받아요' },
  {
    word: '근로소득세액공제',
    mean: '직장인이면 자동으로 세금에서 빼 주는 돈. 세금이 줄면 이것도 같이 줄어요',
  },
]

function LabelList({ items }: { items: { label: string; text: string }[] }) {
  return (
    <div className="space-y-2.5">
      {items.map((x) => (
        <div key={x.label} className="border-l-2 border-brand/30 pl-3">
          <p className="text-[14px] font-semibold text-ink">{x.label}</p>
          <p className="mt-0.5 text-[13px] leading-relaxed text-sub">{x.text}</p>
        </div>
      ))}
    </div>
  )
}

function Fold({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group rounded-card bg-card shadow-card">
      <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-[15px] font-bold text-ink [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown size={18} className="text-cap transition-transform group-open:rotate-180" />
      </summary>
      <div className="px-5 pb-4">{children}</div>
    </details>
  )
}

export default function YearEndGuide() {
  return (
    <div className="space-y-4 pt-4" data-testid="yearend-guide">
      {/* 계산기와 안내를 나누는 머리말 — 흰 카드가 이어져서 어디부터 설명인지 안 보였다 (2026-12-14 가독성) */}
      <p className="px-1 text-[13px] font-bold text-cap">알아 두면 좋은 것</p>
      {/* 이럴 땐 정답이 바뀌어요 — 계산기 결과를 뒤집는 경우라 눈에 띄게 (2026-12-14 결영: 툰 예시는 빼고 이걸 강조) */}
      <section className="rounded-card border-2 border-brand/40 bg-card px-5 py-5 shadow-card">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand text-white">
            <AlertCircle size={16} />
          </span>
          <h2 className="text-[18px] font-extrabold text-ink">이럴 땐 정답이 바뀌어요</h2>
        </div>
        <p className="mt-1.5 text-[13px] text-sub">
          우리 집이 여기 해당하면 위 계산 결과와 달라져요.
        </p>
        <div className="mt-3.5 grid gap-2.5 lg:grid-cols-2">
          {WHEN_CHANGES.map((x, i) => (
            <div key={x.label} className="rounded-xl bg-brand/5 px-4 py-3.5">
              <p className="flex items-center gap-2 text-[15px] font-bold text-brand">
                <span className="tnum flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand text-[11px] text-white">
                  {i + 1}
                </span>
                {x.label}
              </p>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink">{x.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 맨 아래 접이식 */}
      <Fold title="먼저 알아 둘 규칙">
        <LabelList items={BASICS} />
      </Fold>
      <Fold title="낱말 풀이">
        <dl className="space-y-2">
          {WORDS.map((x) => (
            <div key={x.word} className="text-[13px] leading-relaxed sm:flex sm:gap-3">
              <dt className="font-bold text-ink sm:w-[110px] sm:shrink-0">{x.word}</dt>
              <dd className="text-sub">{x.mean}</dd>
            </div>
          ))}
        </dl>
      </Fold>
    </div>
  )
}
