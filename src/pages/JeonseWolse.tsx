import { useMemo, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import AmountInput from '../components/AmountInput'
import ShareArticle, { ShareHero, ShareSection } from '../components/ShareArticle'
import { abbreviateKRW, formatComma } from '../lib/format'
import {
  DEFAULT_JEONSE,
  GAP_STEPS,
  JEONSE_BASE_DATE,
  JEONSE_SAVE_KEY,
  RATE_STEPS,
  computeJeonse,
  guaranteeRate,
  rateSteps,
  readJeonseInput,
  simpleBreakEven,
  type DebtRatio,
  type Guarantee,
  type JeonseInput,
  type PayBand,
} from '../lib/jeonseWolse'

/** 원 → "94" (만원 단위, 반올림) */
const man = (n: number) => Math.round(Math.abs(n) / 10_000).toLocaleString('ko-KR')
const won = (n: number) => `${formatComma(n)}원`
/** 보증금 차액 — "2억 5,000만" */
const eok = (n: number) => abbreviateKRW(n).replace(/원$/, '')

/**
 * 전세 vs 월세, 뭐가 나을까 (2026-12-28) — 로그인 없이 열리는 공개 자료.
 * 돼지툰 「전세 vs 월세」 마지막 장 "숫자만 넣으면 끝! 댓글 남기면 보내드릴게요"로 받은 링크가 오는 자리.
 * 전세금·월세 보증금·월세·금리 네 칸이면 답이 나오고, 보증료·세금은 '더 자세히'에서 더한다.
 */
export default function JeonseWolse() {
  const [v, setV] = useState<JeonseInput>(readJeonseInput)
  const [more, setMore] = useState(
    () => v.ownRate > 0 || v.guarantee !== 'none' || v.pay !== 'none',
  )
  const save = (next: JeonseInput) => {
    setV(next)
    try {
      localStorage.setItem(JEONSE_SAVE_KEY, JSON.stringify(next))
    } catch {
      // 저장이 막힌 브라우저 — 다음에 다시 넣으면 된다
    }
  }
  const set = (patch: Partial<JeonseInput>) => save({ ...v, ...patch })
  const r = useMemo(() => computeJeonse(v), [v])

  const noGap = v.jeonse > 0 && v.deposit >= v.jeonse
  const ready = v.jeonse > 0 && !noGap && v.rent > 0 && v.rate > 0
  const detailed = r.guaranteeFee > 0 || v.pay !== 'none'
  // 자세히를 안 열었으면 대출·내 돈을 나누지 않는다 — 안 물어본 '대출 2억'이 답에 나오면 헷갈린다
  const split = more || detailed || v.ownRate > 0

  return (
    <ShareArticle
      kind="calc"
      hero={
        <ShareHero
          kicker="모아불리 전세·월세"
          title={
            <>
              전세 vs 월세,
              <br />
              우리 집은 뭐가 나을까?
            </>
          }
          lead={
            <>
              같은 집이 전세로도 월세로도 나왔다면
              <br />
              숫자 네 개만 넣어 보세요.
              <br />
              <b>월세가 얼마보다 싸야 이득인지</b> 바로 나와요.
            </>
          }
        />
      }
      side={
        <ShareSection no={1} title="집 두 개 숫자 넣기">
          <div className="space-y-4">
            <Field label="전세금">
              <AmountInput
                man
                ariaLabel="전세금"
                value={v.jeonse}
                onChange={(jeonse) => set({ jeonse })}
              />
            </Field>
            <Field label="월세 보증금">
              <AmountInput
                man
                ariaLabel="월세 보증금"
                value={v.deposit}
                onChange={(deposit) => set({ deposit })}
              />
            </Field>
            <Field label="월세" hint="한 달에 내는 돈">
              <AmountInput
                man
                ariaLabel="월세"
                value={v.rent}
                onChange={(rent) => set({ rent })}
              />
            </Field>
            <Field label="전세대출 금리" hint="은행에서 받은 숫자로">
              <NumberBox
                label="전세대출 금리"
                value={v.rate}
                onChange={(rate) => set({ rate })}
              />
            </Field>
            {noGap && (
              <p role="alert" className="text-[13px] font-bold text-danger">
                월세 보증금이 전세금보다 크거나 같아요. 두 금액을 다시 봐 주세요.
              </p>
            )}

            <button
              type="button"
              onClick={() => setMore((x) => !x)}
              aria-expanded={more}
              className="flex w-full items-center justify-between rounded-xl bg-bg px-4 py-3 text-left text-[14px] font-bold text-sub"
            >
              더 자세히 · 내 돈 이자, 보증보험, 연말정산
              {more ? <ChevronDown size={17} /> : <ChevronRight size={17} />}
            </button>

            {more && (
              <div className="space-y-5">
                <Field label="전세대출 받을 금액">
                  <AmountInput
                    man
                    ariaLabel="전세대출 받을 금액"
                    value={v.loan}
                    onChange={(loan) => set({ loan })}
                  />
                  {v.loan > v.jeonse && (
                    <p className="mt-1 text-[12.5px] font-bold text-danger">
                      대출이 전세금보다 커요. 전세금까지만 계산했어요.
                    </p>
                  )}
                </Field>
                <Field label="내 돈을 예금에 넣으면" hint="비우면 대출 금리와 똑같이">
                  <NumberBox
                    label="내 돈 예금 금리"
                    value={v.ownRate}
                    onChange={(ownRate) => set({ ownRate })}
                    blankZero
                  />
                </Field>
                <Chips<Guarantee>
                  label="전세 보증보험"
                  hint="집주인이 전세금을 못 돌려줄 때를 대비하는 보험이에요"
                  value={v.guarantee}
                  options={[
                    ['none', '안 넣기'],
                    ['apt', '아파트'],
                    ['etc', '빌라·그 밖'],
                  ]}
                  onChange={(guarantee) => set({ guarantee })}
                />
                {v.guarantee !== 'none' && (
                  <Chips<DebtRatio>
                    label="집값에서 전세금과 집주인 빚이 차지하는 만큼"
                    hint="높을수록 보험료가 비싸요. 모르면 가운데로 두세요"
                    value={v.debtRatio}
                    options={[
                      ['70', '70% 이하'],
                      ['80', '80% 이하'],
                      ['over', '80% 넘음'],
                    ]}
                    onChange={(debtRatio) => set({ debtRatio })}
                  />
                )}
                <Chips<PayBand>
                  label="연말정산까지 넣기 (내 연봉)"
                  hint="무주택이고 공제 조건이 맞을 때예요. 월세 세액공제와 전세대출 소득공제를 양쪽에 같이 넣어요"
                  value={v.pay}
                  wrap
                  options={[
                    ['none', '안 넣기'],
                    ['u55', '5,500만원 이하'],
                    ['u80', '8,000만원 이하'],
                    ['o80', '8,000만원 넘음'],
                  ]}
                  onChange={(pay) => set({ pay })}
                />
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                save(DEFAULT_JEONSE)
                setMore(false)
              }}
              className="w-full text-center text-[13px] text-cap underline underline-offset-2"
            >
              예시 숫자로 되돌리기
            </button>
          </div>
        </ShareSection>
      }
      sources={
        <>
          <p className="font-semibold text-sub">계산 기준 ({JEONSE_BASE_DATE})</p>
          <ul className="mt-1.5 space-y-1">
            <li>· 손익분기 월세 = (전세금 − 월세 보증금) × 금리 ÷ 12</li>
            <li>· 전세 보증보험료: 주택도시보증공사(HUG) 요율표, 할인은 빼고 계산</li>
            <li>
              · 월세 세액공제: 연봉 5,500만원 이하 17%, 8,000만원 이하 15%. 2027년에 내는 월세부터
              한도 연 1,400만원
            </li>
            <li>
              · 전세대출 소득공제: 1년 이자의 40%, 연 400만원까지. 줄어드는 세금은 연봉 구간마다 흔한
              세율(15%·24%)로 어림
            </li>
          </ul>
          <p className="mt-3">
            참고용 계산이에요. 금리와 보험료, 공제는 사람과 집에 따라 달라요. 계약하기 전에 은행과
            보증기관에서 내 숫자를 확인해 주세요.
          </p>
        </>
      }
    >
      <ShareSection no={2} title="어느 쪽이 덜 나갈까">
        {ready ? (
          <>
            <div className="rounded-2xl bg-[#F2F7FF] px-5 py-5 text-center" aria-live="polite">
              <p className="text-[14px] font-bold text-sub">월세가 이 금액보다 싸면 월세가 이득</p>
              <p className="tnum mt-1 text-[36px] font-extrabold text-brand">
                약 {man(r.breakEven)}만원
              </p>
              <p className="mt-1 text-[17px] font-extrabold text-ink">
                {r.winner === 'same'
                  ? '지금 숫자로는 둘이 거의 같아요'
                  : `${r.winner === 'rent' ? '월세' : '전세'}가 한 달에 약 ${man(r.diff)}만원 덜 나가요`}
              </p>
              {r.winner !== 'same' && (
                <p className="tnum mt-1 text-[13.5px] text-sub">
                  2년이면 약 {man(r.diff * 24)}만원 차이
                </p>
              )}
            </div>

            <Side
              name="전세로 살면"
              sub={
                split
                  ? `${eok(r.gap)}원이 더 묶여요`
                  : `${eok(r.gap)}원 × ${v.rate}% ÷ 12`
              }
              total={r.jeonseMonthly}
              win={r.winner === 'jeonse'}
              rows={!split ? [] : [
                [`대출 ${eok(r.loanPart)}원 이자`, r.loanInterest],
                [`내 돈 ${eok(r.ownPart)}원이 받았을 이자`, r.ownInterest],
                [
                  `보증보험료 (연 ${guaranteeRate(v.jeonse, v.guarantee, v.debtRatio)}%)`,
                  r.guaranteeFee,
                ],
                ['전세대출 소득공제로 줄어드는 세금', -r.loanTax],
              ]}
            />
            <Side
              name="월세로 살면"
              sub="한 달에 내는 월세"
              total={r.rentMonthly}
              win={r.winner === 'rent'}
              rows={[
                ['월세', v.rent],
                ['월세 세액공제로 줄어드는 세금', -r.credit],
              ]}
            />
            <p className="mt-3 text-[12.5px] leading-relaxed text-cap">
              {v.deposit > 0 &&
                `보증금 ${eok(v.deposit)}원은 전세든 월세든 똑같이 들어가는 돈이라 양쪽에서 뺐어요. `}
              {detailed
                ? '세금과 보험료는 1년치를 12로 나눴어요.'
                : '보증보험료와 연말정산은 아직 안 넣었어요. 위 ‘더 자세히’에서 넣을 수 있어요.'}
            </p>
          </>
        ) : (
          <p className="rounded-2xl bg-bg px-5 py-6 text-center text-[15px] leading-relaxed text-sub">
            {noGap
              ? '월세 보증금이 전세금보다 작아야 계산할 수 있어요.'
              : '전세금, 월세, 금리를 넣으면 여기에 답이 나와요.'}
          </p>
        )}
      </ShareSection>

      {ready && (
        <ShareSection no={3} title="전세대출 금리가 바뀌면">
          <table className="tnum w-full text-[14.5px]">
            <thead>
              <tr className="text-[12.5px] text-cap">
                <th className="pb-2 text-left font-semibold">금리</th>
                <th className="pb-2 text-right font-semibold">손익분기 월세</th>
                <th className="pb-2 text-right font-semibold">덜 나가는 쪽</th>
              </tr>
            </thead>
            <tbody>
              {rateSteps(v.rate).map((rate) => {
                const s = computeJeonse({ ...v, rate })
                const on = rate === v.rate
                return (
                  <tr
                    key={rate}
                    className={`border-t border-line ${on ? 'bg-[#F2F7FF] font-bold text-brand' : 'text-ink'}`}
                  >
                    <td className="py-2.5 pl-1 font-bold">
                      연 {rate}%{on && ' (지금)'}
                    </td>
                    <td className="py-2.5 text-right">약 {man(s.breakEven)}만원</td>
                    <td className="py-2.5 pr-1 text-right">
                      {s.winner === 'same' ? '비슷' : s.winner === 'rent' ? '월세' : '전세'}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </ShareSection>
      )}

      <ShareSection no={ready ? 4 : 3} title="표에서 바로 찾기">
        <p className="mb-3 text-[14px] leading-relaxed text-sub">
          전세금에서 월세 보증금을 뺀 금액을 왼쪽에서 찾으세요. 월세가 표 금액보다 싸면 월세가
          이득이에요.
        </p>
        <table className="tnum w-full text-[14.5px]">
          <thead>
            <tr className="text-[12.5px] text-cap">
              <th className="pb-2 text-left font-semibold">보증금 차이</th>
              {RATE_STEPS.map((x) => (
                <th key={x} className="pb-2 text-right font-semibold">
                  연 {x.toFixed(1)}%
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {GAP_STEPS.map((gap) => (
              <tr key={gap} className="border-t border-line text-ink">
                <td className="py-2.5 pl-1 font-bold">{eok(gap)}</td>
                {RATE_STEPS.map((x) => (
                  <td key={x} className="py-2.5 pr-1 text-right">
                    {man(simpleBreakEven(gap, x))}만
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </ShareSection>

      <ShareSection no={ready ? 5 : 4} title="계약 전에 같이 볼 것">
        <ul className="space-y-2.5 text-[15px] leading-relaxed text-sub [&_b]:font-bold [&_b]:text-ink">
          <li className="rounded-2xl bg-bg p-4">
            <b>관리비가 다르면</b> 월세 집이 더 비싼 만큼 월세 칸에 더해서 넣으세요.
          </li>
          <li className="rounded-2xl bg-bg p-4">
            <b>등기부등본은 월세도 똑같이</b> 확인하세요. 월세도 보증금이 들어가요.
          </li>
          <li className="rounded-2xl bg-bg p-4">
            <b>전세라면 보증보험부터</b> 되는 집인지 계약하기 전에 물어보세요. 안 되는 집도 있어요.
          </li>
          <li className="rounded-2xl bg-bg p-4">
            <b>금액이 비슷하면</b> 큰돈이 덜 묶이는 쪽이 어디인지, 2년 뒤에 그 돈이 필요한지 둘이
            같이 이야기해 보세요.
          </li>
        </ul>
      </ShareSection>
    </ShareArticle>
  )
}

/** 한쪽의 한 달 값 — 0원인 줄은 안 보인다 */
function Side({
  name,
  sub,
  total,
  rows,
  win,
}: {
  name: string
  sub: string
  total: number
  rows: [string, number][]
  win: boolean
}) {
  const shown = rows.filter(([, n]) => Math.round(n) !== 0)
  return (
    <div
      className={`mt-3 rounded-2xl px-4 py-4 ${win ? 'border-2 border-brand bg-white' : 'bg-bg'}`}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-[16px] font-bold text-ink">
          {name}
          {win && (
            <span className="ml-2 rounded-full bg-brand px-2 py-0.5 text-[11.5px] text-white">
              덜 나가요
            </span>
          )}
          <span className="mt-0.5 block text-[12.5px] font-normal text-cap">{sub}</span>
        </span>
        <span
          className={`tnum shrink-0 text-[18px] font-extrabold ${win ? 'text-brand' : 'text-ink'}`}
        >
          {won(total)}
        </span>
      </div>
      {shown.length > 1 && (
        <div className="mt-3 space-y-1.5 border-t border-line pt-3">
          {shown.map(([label, n]) => (
            <p key={label} className="flex justify-between gap-3 text-[13.5px]">
              <span className="text-sub">{label}</span>
              <span className="tnum shrink-0 text-ink">
                {n < 0 && '−'}
                {won(Math.abs(n))}
              </span>
            </p>
          ))}
        </div>
      )}
    </div>
  )
}

/** 금리 칸 — 비우는 중에도 지워지게 입력 글자를 따로 든다 (코픽스 계산기와 같은 방식) */
function NumberBox({
  label,
  value,
  onChange,
  blankZero = false,
}: {
  label: string
  value: number
  onChange: (n: number) => void
  /** 0이면 빈칸으로 보이고, 비우면 0 */
  blankZero?: boolean
}) {
  const show = (n: number) => (blankZero && n === 0 ? '' : String(n))
  const [text, setText] = useState(show(value))
  if (text !== '' && Number(text) !== value && !text.endsWith('.')) setText(show(value))
  return (
    <div className="flex items-center rounded-btn border border-line bg-white px-4 focus-within:border-brand">
      <span className="shrink-0 text-[15px] font-medium text-sub">연</span>
      <input
        type="text"
        inputMode="decimal"
        aria-label={label}
        value={text}
        placeholder={blankZero ? '비워도 돼요' : '4.5'}
        onChange={(e) => {
          const raw = e.target.value.replace(',', '.')
          if (!/^\d{0,2}(\.\d{0,2})?$/.test(raw)) return
          setText(raw)
          if (raw !== '' && raw !== '.') onChange(Number(raw))
          else if (blankZero) onChange(0)
        }}
        onBlur={() => setText(show(value))}
        className="tnum w-full bg-transparent py-3 text-right text-[17px] font-semibold text-ink outline-none placeholder:font-normal placeholder:text-cap"
      />
      <span className="ml-1 shrink-0 text-[15px] font-medium text-sub">%</span>
    </div>
  )
}

function Chips<T extends string>({
  label,
  hint,
  value,
  options,
  onChange,
  wrap = false,
}: {
  label: string
  hint?: string
  value: T
  options: [T, string][]
  onChange: (v: T) => void
  wrap?: boolean
}) {
  return (
    <div>
      <p className="text-[14px] font-semibold text-ink">{label}</p>
      {hint && <p className="mt-0.5 text-[12.5px] leading-relaxed text-cap">{hint}</p>}
      <div
        className={`mt-1.5 gap-1.5 ${wrap ? 'grid grid-cols-2' : 'flex'}`}
        role="group"
        aria-label={label}
      >
        {options.map(([k, text]) => (
          <button
            key={k}
            type="button"
            onClick={() => onChange(k)}
            aria-pressed={value === k}
            className={`flex-1 rounded-xl py-2.5 text-[14px] font-bold ${
              value === k ? 'bg-ink text-white' : 'bg-bg text-sub'
            }`}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <p>
        <span className="text-[14px] font-semibold text-ink">{label}</span>
        {hint && <span className="ml-1.5 text-[12px] text-cap">{hint}</span>}
      </p>
      <div className="mt-1.5">{children}</div>
    </div>
  )
}
