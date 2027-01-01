import { useMemo, useState } from 'react'
import AmountInput from '../components/AmountInput'
import { Chips, Field, Row } from '../components/CalcFields'
import ShareArticle, { ShareHero, ShareSection } from '../components/ShareArticle'
import { formatComma } from '../lib/format'
import { useFxRates } from '../lib/fx'
import {
  BAG_BASE_DATE,
  BAG_SAVE_KEY,
  CUSTOMS_URL,
  DEFAULT_BAG,
  RATE_OF,
  computeBag,
  readBagInput,
  type BagInput,
  type ItemKind,
} from '../lib/japanBag'

const won = (n: number) => `${formatComma(Math.round(n))}원`
const man = (n: number) => Math.round(Math.abs(n) / 10_000).toLocaleString('ko-KR')

/**
 * 일본에서 사면 얼마 아낄까 (2027-01-01) — 로그인 없이 열리는 공개 자료.
 * 돼지툰 「일본에서 명품 산다고?」 마지막 장 "물건 가격 넣으면 바로 계산되는 계산기"로 받은 링크가 오는 자리.
 */
export default function JapanBag() {
  const [v, setV] = useState<BagInput>(readBagInput)
  const rates = useFxRates()
  const set = (patch: Partial<BagInput>) => {
    const next = { ...v, ...patch }
    setV(next)
    try {
      localStorage.setItem(BAG_SAVE_KEY, JSON.stringify(next))
    } catch {
      // 저장이 막힌 브라우저 — 다음에 다시 넣으면 된다
    }
  }
  const r = useMemo(() => computeBag(v, rates), [v, rates])
  const ready = v.korea > 0 && v.yen > 0

  return (
    <ShareArticle
      kind="calc"
      hero={
        <ShareHero
          kicker="모아불리 일본 쇼핑"
          title={
            <>
              일본에서 사면
              <br />
              진짜 얼마나 쌀까?
            </>
          }
          lead={
            <>
              한국 가격과 일본 가격만 넣어 보세요.
              <br />
              환급받는 돈과 한국 올 때 내는 세금까지 넣어서
              <br />
              <b>실제로 아끼는 돈</b>을 계산해요.
            </>
          }
        />
      }
      side={
        <ShareSection no={1} title="물건 가격 넣기">
          <div className="space-y-5">
            <Field label="한국 판매가">
              <AmountInput man ariaLabel="한국 판매가" value={v.korea} onChange={(korea) => set({ korea })} />
            </Field>
            <Field label="일본 매장 가격" hint="소비세까지 낸 값">
              <AmountInput suffix="엔" ariaLabel="일본 매장 가격" value={v.yen} onChange={(yen) => set({ yen })} />
              {v.yen > 0 && <p className="tnum mt-1.5 text-[12.5px] text-cap">약 {man(r.shop)}만원</p>}
            </Field>
            <Chips<ItemKind>
              label="어떤 물건이에요?"
              value={v.kind}
              options={[
                ['bag', '가방·시계'],
                ['wear', '옷·신발'],
                ['etc', '그 외'],
              ]}
              onChange={(kind) => set({ kind })}
            />
            <Chips<'y' | 'n'>
              label="일본 소비세 돌려받기"
              hint="같은 매장에서 하루에 세금 빼고 5,000엔 이상 사고, 90일 안에 일본에서 나올 때 공항 세관 확인을 받으면 돼요"
              value={v.refund ? 'y' : 'n'}
              options={[
                ['y', '받아요'],
                ['n', '안 받아요'],
              ]}
              onChange={(x) => set({ refund: x === 'y' })}
            />
            <Chips<'0' | '1' | '2'>
              label="해외 결제 수수료"
              hint="카드마다 달라요. 모르면 안 넣어도 돼요"
              value={v.fee >= 2 ? '2' : v.fee >= 1 ? '1' : '0'}
              options={[
                ['0', '안 넣기'],
                ['1', '1%'],
                ['2', '2%'],
              ]}
              onChange={(x) => set({ fee: Number(x) })}
            />
            <button
              type="button"
              onClick={() => set(DEFAULT_BAG)}
              className="w-full py-2 text-center text-[13px] text-cap underline underline-offset-2"
            >
              예시 숫자로 되돌리기
            </button>
          </div>
        </ShareSection>
      }
      sources={
        <>
          <p className="font-semibold text-sub">계산 기준 ({BAG_BASE_DATE})</p>
          <ul className="mt-1.5 space-y-1">
            <li>
              · 환율: 유럽중앙은행 기준 환율(100엔 {won(rates.JPY * 100)}, 1달러 {won(rates.USD)}). 세관은
              관세청이 주마다 정하는 환율을 써서 조금 달라요
            </li>
            <li>· 면세 한도: 한 사람에 800달러. 다른 물건도 샀으면 모두 더해서 봐요</li>
            <li>
              · 세율: 가방과 그 밖의 물건 15%, 옷과 신발 18%(관세청 간이세율). 고급 가방과 시계는 28만
              8,450원 + 192만 3,000원을 넘는 금액의 45%
            </li>
            <li>· 자진신고 감면: 세금의 30%, 20만원까지</li>
            <li>· 신고 안 했을 때: 낼 세금의 40%를 더 내요. 2년 안에 2번 이상이면 60%예요</li>
          </ul>
          <p className="mt-3">
            어림 계산이에요. 보석, 술, 담배, 향수는 기준이 따로 있어요. 소비세 환급을 확인할 수 없으면 세관이
            환급 전 가격으로 볼 수도 있어요.
          </p>
        </>
      }
    >
      <ShareSection no={2} title="진짜 아끼는 돈">
        {ready ? (
          <>
            <div className="rounded-2xl bg-[#F2F7FF] px-5 py-5 text-center" aria-live="polite">
              <p className="text-[14px] font-bold text-sub">
                {r.saving >= 0 ? '자진신고하고 세금까지 내면' : '세금까지 내면 한국에서 사는 게 더 싸요'}
              </p>
              <p className="tnum mt-1 text-[36px] font-extrabold text-brand">
                약 {man(r.saving)}만원 {r.saving >= 0 ? '아껴요' : '손해예요'}
              </p>
              {r.looks > 0 && r.looks - r.saving >= 5_000 && (
                <p className="tnum mt-1 text-[13.5px] text-sub">
                  세금을 빼고 보면 약 {man(r.looks)}만원 싸 보여요
                </p>
              )}
            </div>
            {r.luxury && (
              <div role="alert" className="mt-3 rounded-2xl bg-[#FFF4F4] px-4 py-4 text-[14px] leading-relaxed text-ink">
                <b>200만원이 넘는 가방과 시계는 세금이 더 나올 수 있어요.</b> 사기 전에 관세청 예상세액 조회로 꼭
                확인해 주세요.
              </div>
            )}
            <div className="mt-3 space-y-2.5 rounded-2xl bg-bg p-4">
              <Row label="일본에서 결제">{won(r.shop)}</Row>
              {r.back > 0 && <Row label="소비세 환급">−{won(r.back)}</Row>}
              {r.fee > 0 && <Row label="결제 수수료">{won(r.fee)}</Row>}
              <Row label="한국 입국 세금">{won(r.duty)}</Row>
              {r.cut > 0 && <Row label="자진신고 감면">−{won(r.cut)}</Row>}
              <div className="border-t border-line pt-2.5">
                <Row label="실제로 드는 돈" strong>
                  {won(r.total)}
                </Row>
              </div>
            </div>
          </>
        ) : (
          <p className="rounded-2xl bg-bg px-5 py-6 text-center text-[15px] leading-relaxed text-sub">
            한국 가격과 일본 가격을 넣으면 여기에 답이 나와요.
          </p>
        )}
      </ShareSection>

      {ready && (
        <ShareSection no={3} title="세금은 이렇게 나왔어요">
          {r.taxable > 0 ? (
            <div className="space-y-2.5 rounded-2xl bg-bg p-4">
              <Row label="환급까지 뺀 물건값">{won(r.price)}</Row>
              <Row label="면세 한도 800달러">−{won(r.free)}</Row>
              <Row label="세금이 붙는 금액">{won(r.taxable)}</Row>
              <Row label={r.duty > r.taxable * RATE_OF[v.kind] + 10 ? '세금 (고급 가방 세율)' : `세금 ${RATE_OF[v.kind] * 100}%`}>
                {won(r.duty)}
              </Row>
            </div>
          ) : (
            <p className="rounded-2xl bg-bg p-4 text-[15px] leading-relaxed text-sub">
              면세 한도 800달러(약 {man(r.free)}만원) 안이라 낼 세금이 없어요. 다른 물건도 샀다면 더해서 봐야
              해요.
            </p>
          )}
        </ShareSection>
      )}

      {ready && r.duty > 0 && (
        <ShareSection no={4} title="신고하면, 안 하고 걸리면">
          <div className="grid grid-cols-2 gap-2.5 text-center">
            <div className="rounded-2xl border-2 border-brand bg-white px-2 py-4">
              <p className="text-[13.5px] font-bold text-sub">자진신고</p>
              <p className="tnum mt-1 text-[18px] font-extrabold text-brand">{won(r.duty - r.cut)}</p>
            </div>
            <div className="rounded-2xl bg-bg px-2 py-4">
              <p className="text-[13.5px] font-bold text-sub">안 하고 걸리면</p>
              <p className="tnum mt-1 text-[18px] font-extrabold text-danger">{won(r.duty + r.penalty)}</p>
            </div>
          </div>
          <p className="mt-3 text-[13px] leading-relaxed text-cap">
            한국에 들어올 때 내는 세금만 비교했어요. 벌금을 내거나 물건을 뺏길 수도 있어요.
          </p>
        </ShareSection>
      )}

      <ShareSection no={ready ? (r.duty > 0 ? 5 : 4) : 3} title="사기 전에 확인할 것">
        <ul className="space-y-2.5 text-[15px] leading-relaxed text-sub [&_b]:font-bold [&_b]:text-ink">
          <li className="rounded-2xl bg-bg p-4">
            <b>한국에서 수리가 되는지</b> 물어보세요. 일본에서 산 물건은 안 되는 곳도 있어요.
          </li>
          <li className="rounded-2xl bg-bg p-4">
            <b>800달러는 한 사람 기준</b>이에요. 부부가 같이 가도 가방 하나에 두 명분을 합칠 수 없어요.
          </li>
        </ul>
        <a
          href={CUSTOMS_URL}
          target="_blank"
          rel="noreferrer"
          className="mt-4 block rounded-btn bg-brand py-3.5 text-center text-[15px] font-bold text-white"
        >
          관세청에서 예상세액 조회하기
        </a>
      </ShareSection>
    </ShareArticle>
  )
}
