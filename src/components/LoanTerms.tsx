/**
 * 대출 말 풀이 (2026-12-22 초보자 검수: 스트레스 DSR·방공제·체증식에 쉬운 설명이 없었다).
 * 대출 이자 계산기와 내집마련 대출 찾기가 같이 쓴다.
 */
const METHODS: [string, string][] = [
  ['원리금균등', '원금과 이자를 합쳐 매달 같은 돈을 내요'],
  ['원금균등', '원금을 똑같이 나눠 내요. 처음에 많이 내고 갈수록 줄어요'],
  ['체증식', '처음엔 적게 내고 갈수록 많이 내요'],
  ['만기일시', '매달 이자만 내고 원금은 마지막에 한 번에 갚아요'],
]

const LIMITS: [string, string][] = [
  ['LTV', '집값의 몇 %까지 빌려주는지'],
  ['DTI', '연소득에서 주담대 원리금과 다른 대출 이자가 차지하는 비율'],
  ['DSR', '연소득에서 모든 대출의 원리금이 차지하는 비율'],
  ['스트레스 DSR', '나중에 금리가 오를 걸 더해서 계산한 DSR. 한도가 줄어요'],
  ['방공제', '세입자에게 먼저 돌려줄 보증금만큼 한도에서 빼는 것'],
]

export default function LoanTerms({ limits = false }: { limits?: boolean }) {
  return (
    <details className="rounded-card bg-card px-4 py-3 shadow-card">
      <summary className="cursor-pointer text-[13.5px] font-bold text-ink">
        어려운 말 쉽게 보기
      </summary>
      <dl className="mt-2 space-y-1.5 text-[12.5px] leading-relaxed">
        {[...(limits ? LIMITS : []), ...METHODS].map(([word, mean]) => (
          <div key={word}>
            <dt className="inline font-bold text-ink">{word}</dt>
            <dd className="inline text-sub"> · {mean}</dd>
          </div>
        ))}
      </dl>
    </details>
  )
}
