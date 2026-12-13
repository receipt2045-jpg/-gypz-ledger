import { ChevronDown } from 'lucide-react'

/**
 * 연말정산 계산기 아래 안내 — 예전 머니툰 자료(/money/yeonmal-card)를 계산기 화면 하나로 합침 (2026-12-14 결영).
 * 계산기 바로 아래: 툰 예시 다시 계산 · 이럴 땐 정답이 바뀌어요
 * 맨 아래 접이식: 먼저 알아 둘 규칙 · 낱말 풀이
 * 2026년에 쓴 돈(2027년 1월 연말정산) 기준. 툰 예시 숫자는 yearEndTax.test.ts '툰 예시 12-14'와 같다.
 */

const TOON_EXAMPLE = [
  { how: '800만 원씩 반반', ded: '아내 7만 5천 원', saved: '약 5천 원' },
  { how: '아내 카드로 몰기', ded: '아내 127만 5천 원', saved: '약 9만 5천 원', best: true },
  { how: '남편 카드로 몰기', ded: '남편 52만 5천 원', saved: '약 8만 7천 원' },
]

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
    text: '문턱을 넘은 돈 중 신용카드는 15%, 체크카드·현금영수증은 30%, 전통시장·대중교통은 40%가 공제돼요.',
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
        <div key={x.label}>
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
    <div className="space-y-4" data-testid="yearend-guide">
      {/* 툰 예시 다시 계산 */}
      <section className="rounded-card bg-card px-5 py-4 shadow-card">
        <h2 className="text-[15px] font-bold text-ink">툰 예시 다시 계산</h2>
        <p className="mt-0.5 text-[12px] text-cap">
          남편 연봉 5천 · 아내 3천 · 생활비 1,600만 원
        </p>
        <ul className="mt-3 space-y-1.5">
          {TOON_EXAMPLE.map((r) => (
            <li
              key={r.how}
              className={`flex items-center justify-between gap-3 rounded-xl px-4 py-3 ${
                r.best ? 'bg-brand text-white' : 'bg-bg text-ink'
              }`}
            >
              <div className="min-w-0">
                <p className="text-[14px] font-bold">{r.how}</p>
                <p className={`tnum text-[12px] ${r.best ? 'text-white/80' : 'text-cap'}`}>
                  카드 공제 {r.ded}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className={`text-[11px] ${r.best ? 'text-white/80' : 'text-cap'}`}>줄어드는 세금</p>
                <p className="tnum text-[16px] font-extrabold">{r.saved}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[12px] leading-relaxed text-cap">
          지방소득세까지 넣은 대략 계산이에요. 공제 금액은 아내 쪽이 2배 넘게 크지만, 연봉 낮은 쪽은
          근로소득세액공제가 같이 줄어서 실제 차이는 이 정도예요. 반반은 둘 다 문턱을 거의 못 넘어서
          손해예요.
        </p>
      </section>

      {/* 이럴 땐 정답이 바뀌어요 */}
      <section className="rounded-card bg-card px-5 py-4 shadow-card">
        <h2 className="mb-2.5 text-[15px] font-bold text-ink">이럴 땐 정답이 바뀌어요</h2>
        <LabelList items={WHEN_CHANGES} />
      </section>

      {/* 맨 아래 접이식 */}
      <Fold title="먼저 알아 둘 규칙">
        <LabelList items={BASICS} />
      </Fold>
      <Fold title="낱말 풀이">
        <dl className="space-y-2">
          {WORDS.map((x) => (
            <div key={x.word} className="flex gap-3 text-[13px] leading-relaxed">
              <dt className="w-[110px] shrink-0 font-bold text-ink">{x.word}</dt>
              <dd className="text-sub">{x.mean}</dd>
            </div>
          ))}
        </dl>
      </Fold>
    </div>
  )
}
