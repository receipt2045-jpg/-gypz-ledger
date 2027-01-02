import { man1 as man } from '../lib/format'
import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import ShareArticle, { ShareHero, ShareSection } from '../components/ShareArticle'
import {
  GIFT_LIMIT_MINOR,
  PERIODIC_RATE,
  periodicGiftValue,
  periodicMaxMonthly,
} from '../lib/childMoney'

/** 원 → "2,047" (만원 단위) */
const UPDATED = '2027년 1월 2일'
const MONTHLY_OPTIONS = [100_000, 150_000, 189_000, 200_000, 300_000] as const
const YEAR_OPTIONS = [5, 10] as const
/** 증여계약서·평가 계산표 양식 (2027-01-02) — 1·2쪽 빈 양식, 3·4쪽 채운 예시. public/files/gift */
const FORM_URL = 'https://moabuli.com/files/gift/moabuli-gift-contract'

/**
 * 아이 통장 증여 신고 정리 (2026-10-27) — 로그인 없이 열리는 공개 자료.
 * 얼마까지 세금이 없나 → 0원이어도 왜 신고하나 → 한 번에 / 그때그때 / 정기금 / 기한 지나서 →
 * 증여계약서 쓰는 법·양식(2027-01-02) → 홈택스 순서 → 조심할 것. 모아불리 아이 통장 카드의 '신고하는 법'이 여기로 온다.
 */
export default function GiftGuide() {
  const navigate = useNavigate()
  const [monthly, setMonthly] = useState<number>(189_000)
  const [years, setYears] = useState<(typeof YEAR_OPTIONS)[number]>(10)
  const value = periodicGiftValue(monthly, years)
  const paid = monthly * 12 * years
  const within = value <= GIFT_LIMIT_MINOR

  return (
    <ShareArticle
      kind="guide"
      toc={[
        { no: 1, title: '얼마까지 세금이 없을까' },
        { no: 2, title: '세금이 0원인데 왜 신고해요?' },
        { no: 3, title: '한 번에? 나눠서? 나중에?' },
        { no: 4, title: '증여계약서 쓰는 법' },
        { no: 5, title: '홈택스로 신고하는 순서' },
        { no: 6, title: '이것만 조심하세요' },
      ]}
      hero={
        <ShareHero
          kicker="모아불리 증여 신고 정리"
          title={
            <>
              아이 통장에 넣은 돈,
              <br />
              증여 신고 해야 할까?
            </>
          }
          lead={
            <>
              10년 동안 2,000만원 안이면 세금은 0원이에요.
              <br />
              그래도 <b className="font-bold text-[#FFD66B]">신고해 두면</b> 나중에
              <br />
              "이건 아이 돈"이라고 말할 수 있어요.
            </>
          }
        />
      }
      sources={
        <>
          <p className="font-semibold text-sub">자료 출처</p>
          <ul className="mt-1.5 space-y-1">
            <li>· 상속세 및 증여세법 53조(증여재산공제), 53조의2(혼인·출산 증여재산공제)</li>
            <li>· 같은 법 68조(신고 기한 3개월), 69조(신고세액공제 3%), 57조(세대생략 할증)</li>
            <li>
              · 같은 법 시행령 62조(정기금 평가), 시행규칙 19조의2(연 {PERIODIC_RATE * 100}%)
            </li>
            <li>
              · 국세청 서면인터넷방문상담4팀-1137(매달 줄 돈을 한 번에 신고), 서면-2019-상속증여-0012(첫
              1년 치 계산), 서면-2020-상속증여-4749(아동수당)
            </li>
            <li>· 대법원 81다649(부모가 아이를 대신해 증여계약을 맺어도 유효)</li>
            <li>
              · 국세기본법 47조의2(무신고 가산세), 47조의4(납부지연 가산세), 48조(가산세 감면)
            </li>
            <li>· 국세청 증여세 항목별 설명(10년 합산), 택스워치 2026년 1·2월 기사(세뱃돈·아동수당, 홈택스 순서)</li>
          </ul>
          <p className="mt-3">
            {UPDATED} 기준으로 정리한 참고용 글이에요. 집마다 상황이 달라서, 큰돈을 주거나 공제를
            넘을 때는 국세청(126)이나 세무사에게 확인해 주세요.
          </p>
        </>
      }
    >
      {/* ── 1. 공제 */}
      <ShareSection no={1} title="얼마까지 세금이 없을까">
        <div className="space-y-2">
          <Row label="미성년 자녀" value="10년간 2,000만원" />
          <Row label="성년 자녀" value="10년간 5,000만원" />
          <Row label="결혼·출산 때 부모에게" value="+1억원" />
        </div>
        <ul className="mt-4 space-y-2 text-[14.5px] leading-relaxed text-sub [&_b]:font-bold [&_b]:text-ink">
          <li>
            · 엄마·아빠·할머니·할아버지가 준 돈을 <b>모두 합쳐서</b> 2,000만원이에요. 한 사람당이
            아니에요. 한국에 사는 아이 기준이에요.
          </li>
          <li>
            · 10년은 <b>준 날부터 거꾸로</b> 세어요. 태어나서 2,000만, 10년이 지나고 2,000만, 또 10년이
            지나 성년이 된 뒤 5,000만원을 주면 <b>9,000만원</b>까지 세금 없이 줄 수 있어요.
          </li>
          <li>
            · 결혼·출산 공제는 혼인신고 전후 2년, 또는 아이를 낳거나 입양하고 2년 안에 내
            부모님이 나에게 줄 때 쓰는 거예요. 한 사람당 둘을 <b>합쳐서 1억원</b>까지예요.
          </li>
        </ul>
      </ShareSection>

      {/* ── 2. 왜 신고 */}
      <ShareSection no={2} title="세금이 0원인데 왜 신고해요?">
        <p className="text-[15px] leading-relaxed text-sub">
          공제 안이라 낼 세금이 없으면, 신고를 안 해도 가산세는 없어요. 그래도 신고하는 집이 많은
          이유는 세 가지예요.
        </p>
        <ol className="mt-4 space-y-2.5">
          <Step n={1} title="넣은 날짜·금액이 국세청에 남아요">
            부모 통장에서 아이 통장으로 보낸 돈을 '증여'로 신고했다는 기록이 남아요.
          </Step>
          <Step n={2} title="불어난 돈도 아이 돈이라고 말하기 쉬워요">
            신고한 돈을 주식·펀드로 굴려 늘어난 것도요. 대신 부모가 도로 꺼내 쓰지 않아야 해요. 신고를
            안 했으면 나중에
            아이가 집 살 때 그 돈이 어디서 났는지 설명하기 어려울 수 있어요.
          </Step>
          <Step n={3} title="10년을 세기 쉬워져요">
            언제 얼마를 줬는지 남아 있어야 10년 뒤 다시 2,000만원을 줄 때 헷갈리지 않아요.
          </Step>
        </ol>
      </ShareSection>

      {/* ── 3. 방법 */}
      <ShareSection no={3} title="한 번에? 나눠서? 나중에?">
        <div className="space-y-3">
          <Way tag="A" name="한 번에 넣고 바로 신고">
            2,000만원을 한 번에 아이 통장으로 보내고, <b>보낸 달 말일부터 3개월 안</b>에 신고해요.
            일찍 넣을수록 오래 굴릴 수 있고 신고도 한 번이면 끝나요. 목돈이 있어야 하는 게
            단점이에요.
          </Way>
          <Way tag="B" name="그때그때 넣고 신고">
            아이 몫으로 모아 주려고 여러 번 넣을 때는 <b>넣을 때마다 그 달 말일부터 3개월 안에 신고</b>하는 게
            원칙이에요. 이번에 넣기 전 10년 동안 엄마·아빠가 준 돈이 합쳐서 1,000만원 이상이면 그 돈도 같이 적어요. 이미 기한이 지난 건 아래 D처럼 하면
            돼요.
          </Way>
          <Way tag="C" name="매달 정해진 돈 + 처음 한 번만 신고 (정기금)">
            "매달 18만9천원씩 10년 준다"처럼 <b>증여계약서</b>를 쓰고, <b>첫 입금한 달 말일부터 3개월 안</b>에
            한 번만 신고해요. 나중에 줄 돈은 연 {PERIODIC_RATE * 100}% 이자만큼 깎아서 계산해요. 그래서 10년 동안
            2,268만원을 넣어도 증여로는 약 1,993만원만 잡혀요. 기한 안에 신고해야 이렇게 계산할 수 있어요.
          </Way>

          {/* 정기금 계산 */}
          <div className="rounded-2xl border border-line px-4 py-4">
            <p className="text-[15px] font-extrabold text-ink">정기금으로 하면 얼마로 잡힐까</p>
            <div className="mt-3 grid grid-cols-5 gap-1" role="group" aria-label="매달 넣는 돈">
              {MONTHLY_OPTIONS.map((m) => (
                <button
                  key={m}
                  onClick={() => setMonthly(m)}
                  aria-pressed={monthly === m}
                  className={`whitespace-nowrap rounded-lg py-2 text-[13px] font-bold ${
                    monthly === m ? 'bg-ink text-white' : 'bg-bg text-sub'
                  }`}
                >
                  {man(m)}만
                </button>
              ))}
            </div>
            <div className="mt-1.5 flex gap-1" role="group" aria-label="몇 년">
              {YEAR_OPTIONS.map((y) => (
                <button
                  key={y}
                  onClick={() => setYears(y)}
                  aria-pressed={years === y}
                  className={`flex-1 rounded-lg py-2 text-[13px] font-bold ${
                    years === y ? 'bg-ink text-white' : 'bg-bg text-sub'
                  }`}
                >
                  {y}년
                </button>
              ))}
            </div>
            <div className="mt-3 space-y-1.5 text-[14px]">
              <div className="flex justify-between">
                <span className="text-sub">실제로 넣는 돈</span>
                <span className="tnum font-bold text-ink">{man(paid)}만원</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sub">증여로 잡히는 돈</span>
                <span className={`tnum font-extrabold ${within ? 'text-brand' : 'text-danger'}`}>
                  약 {Math.round(value / 10_000).toLocaleString('ko-KR')}만원
                </span>
              </div>
            </div>
            <p className="mt-2 text-[12.5px] leading-relaxed text-sub">
              {within
                ? '2,000만원 공제 안이에요.'
                : `2,000만원을 넘어요. ${years}년이면 월 ${man(periodicMaxMonthly(years))}만원까지가 공제 안이에요.`}{' '}
              첫 1년 치는 그대로, 2년째부터는 1.03으로 해마다 한 번씩 더 나눈 금액이에요. 신고 전에 국세청(126)에 한
              번 확인하세요.
            </p>
          </div>

          <Way tag="D" name={'기한이 지났다면 — 기한\u00a0후\u00a0신고'}>
            3개월이 지나도 세무서가 세금을 정해 알려 오기 전이면 홈택스에서 <b>기한 후 신고</b>로 할 수 있어요. 공제 안이라 낼 세금이
            0원이면 가산세도 0원이에요. 세금이 생기는 금액이면 신고 안 한 가산세(20%)와 하루
            0.022%씩 붙는 납부지연 가산세가 있어요. 빨리 신고할수록 신고 안 한 가산세를 깎아줘요(1주일
            안 75%, 1개월 안 50%, 3개월 안 30%, 6개월 안 20%). 1주일 구간은 2027년에 새로 생겼어요. 세무서가 세금을 정하려는 걸 알고 나서 신고하면 안
            깎아줘요. 오래된 건 <b>이체 내역</b>으로 날짜를 증명해요.
          </Way>
        </div>
        <p className="mt-4 rounded-xl bg-[#F2F7FF] px-4 py-3 text-[13.5px] leading-relaxed text-sub">
          낼 세금이 있을 때 기한 안에 신고하면 세금을 <b className="font-bold text-ink">3%</b>{' '}
          깎아줘요(신고세액공제). 기한 후 신고엔 없어요.
        </p>
      </ShareSection>

      {/* ── 4. 계약서 */}
      <ShareSection no={4} title="증여계약서 쓰는 법">
        <p className="text-[15px] leading-relaxed text-sub">
          매달 나눠 줄 때(C) 쓰는 서류예요. 나라에서 정한 양식은 따로 없고, 아래 내용이 들어가면 돼요.
          공증도 꼭 받아야 하는 건 아니에요.
        </p>
        <dl className="mt-4 divide-y divide-line rounded-2xl bg-bg px-4">
          <Item label="사람">주는 사람(증여자)과 받는 아이(수증자)의 이름, 생년월일, 주소, 관계</Item>
          <Item label="금액">매달 189,000원, 모두 22,680,000원</Item>
          <Item label="기간">2027년 3월부터 2037년 2월까지, 매달 10일에 120번</Item>
          <Item label="통장">보내는 부모 통장과 받는 아이 통장</Item>
          <Item label="서명">주는 사람, 그리고 아이를 대신하는 부모(법정대리인)</Item>
        </dl>
        <p className="mt-4 text-[14.5px] leading-relaxed text-sub">
          아이가 미성년이면 부모가 대신 서명해요. 돈을 주는 사람이 엄마나 아빠여도 괜찮아요. 보내는 날은
          1일에서 28일 사이로 정해야 2월에도 안 헷갈려요. 첫 돈을 보내기 전에 써 두세요.
        </p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <FormLink href={`${FORM_URL}.pdf`}>증여계약서 양식 받기 (PDF)</FormLink>
          <FormLink href={`${FORM_URL}.docx`}>증여계약서 양식 받기 (워드)</FormLink>
        </div>
        <p className="mt-3 text-[13.5px] leading-relaxed text-sub">
          앞 두 장은 빈 양식, 뒤 두 장은 채운 예시예요. 신고할 금액을 구하는 계산표도 같이 넣었어요.
        </p>
        <div className="mt-5 rounded-xl bg-[#F2F7FF] px-4 py-4">
          <p className="text-[15px] font-bold text-ink">쓰기 전에 두 가지만 보세요</p>
          <ul className="mt-2 space-y-2 text-[14px] leading-relaxed text-sub [&_b]:font-bold [&_b]:text-ink">
            <li>
              · 10년 동안 꾸준히 보낼 수 있는 금액으로 정하세요. 중간에 멈춰도 처음 신고한 금액은{' '}
              <b>다시 계산해 주지 않을 수 있어요</b>.
            </li>
            <li>
              · 월 18만9천원씩 10년이면 2,000만원 공제를 거의 다 써요. 그 10년 안에 할머니·할아버지가 준
              큰돈이 있으면 <b>합쳐서 2,000만원을 넘을 수 있어요</b>.
            </li>
          </ul>
        </div>
      </ShareSection>

      {/* ── 5. 홈택스 */}
      <ShareSection no={5} title="홈택스로 신고하는 순서">
        <ol className="space-y-2.5">
          <Step n={1} title="서류 먼저 PDF로">
            부모 통장 → 아이 통장 이체 내역, 가족관계증명서. 매달 나눠 주는 거면 증여계약서와
            평가 계산표도요.
          </Step>
          <Step n={2} title="홈택스에 아이 이름으로 로그인">
            증여세는 받는 사람(아이)이 내는 세금이라 아이 이름으로 신고해요. 만 14세가 안 됐으면 부모 동의를
            받아 아이 아이디를 만들어요. 들어가서 세금신고 → 증여세 신고 → 정기신고를 골라요. 기한이 지났으면
            기한 후 신고예요. 메뉴 이름은 바뀔 수 있어요.
          </Step>
          <Step n={3} title="받는 사람·주는 사람 넣기">
            아이와 부모 주민번호, 관계(부·모·조부모)를 넣어요.
          </Step>
          <Step n={4} title="얼마를 언제 줬는지">
            재산 종류는 '현금', 증여일은 이체한 날, 금액을 넣어요. 전에 준 돈을 합쳐야 하면(위의 B) 그 금액도 적어요. 매달 나눠 주는 거면 증여일은 첫 이체한 날, 금액은 평가 계산표의 합계예요.
          </Step>
          <Step n={5} title="공제 넣고 0원 확인">
            미성년 자녀 공제는 10년 동안 모두 2,000만원까지예요. 공제를 넣고 낼 세금이 0원인지 확인해요.
            전에 준 돈을 합쳐 적었다면 공제 칸에 얼마를 넣을지 126에 물어보고 적으세요.
          </Step>
          <Step n={6} title="신고서 내고 서류 올리기">
            신고서를 낸 다음 증빙서류 제출 화면에서 PDF를 올리고, 접수증을 저장해요. 모아불리 자산 탭 아이 통장 카드에서 '증여
            신고했어요'로 남겨두면 아직 안 한 돈이 한눈에 보여요.
          </Step>
        </ol>
        <p className="mt-3 text-[12.5px] leading-relaxed text-cap">
          막히면 국세청 상담센터 126 → 상속·증여세로 물어보면 돼요. 세무서에 직접 내도 돼요.
        </p>
      </ShareSection>

      {/* ── 6. 조심 */}
      <ShareSection no={6} title="이것만 조심하세요">
        <ul className="space-y-2.5 text-[14.5px] leading-relaxed text-sub [&_b]:font-bold [&_b]:text-ink">
          <li>
            · 현금 입금 말고 <b>부모 통장 → 아이 통장 이체</b>로 넣어요. 이체 기록이 제일 좋은
            증거예요.
          </li>
          <li>
            · 할머니·할아버지가 손주에게 바로 주면 엄마·아빠 몫과 <b>같은 2,000만원</b>을 나눠 써요.
            공제를 넘어 세금이 생기면 세대를 건너뛴 증여라 보통 30%가 더 붙어요.
          </li>
          <li>· 증여세를 부모가 대신 내주면 그 돈도 증여예요.</li>
          <li>
            · 세뱃돈·돌 축하금처럼 상식선의 돈은 증여세를 매기지 않아요. 그런데 그 돈으로 주식을 사면 증여로
            볼 수 있다는 국세청 설명이 있어요. 굴릴 돈이면 신고해 두는 게 마음 편해요.
          </li>
          <li>
            · 아동수당·부모급여를 <b>아이 통장으로 바로</b> 받으면 증여세를 안 매긴다는 게 국세청 답변이에요.
            그 돈으로 주식을 사면 다르게 볼 수 있다는 국세청 설명도 있으니, 투자할 거면 126에 먼저 물어보세요.
          </li>
        </ul>
        <button
          onClick={() => navigate('/child-benefit')}
          className="mt-4 w-full rounded-btn bg-bg py-3.5 text-[14px] font-bold text-ink active:bg-line"
        >
          부모급여·아동수당 앞으로 몇 달 더 받을까 →
        </button>
      </ShareSection>
    </ShareArticle>
  )
}

function Way({ tag, name, children }: { tag: string; name: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl bg-bg p-4">
      <p className="flex items-center gap-2 text-[16px] font-extrabold text-ink">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-ink text-[12.5px] text-white">
          {tag}
        </span>
        {name}
      </p>
      <p className="mt-1.5 text-[14.5px] leading-relaxed text-sub [&_b]:font-bold [&_b]:text-ink">
        {children}
      </p>
    </div>
  )
}

/** 계약서에 적을 것 한 줄 */
function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-4 py-3.5">
      <dt className="w-9 shrink-0 text-[14.5px] font-bold text-ink">{label}</dt>
      <dd className="min-w-0 text-[14.5px] leading-relaxed text-sub">{children}</dd>
    </div>
  )
}

function FormLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="block whitespace-nowrap rounded-btn bg-brand px-3 py-3.5 text-center text-[15px] font-bold text-white transition hover:brightness-105"
    >
      {children}
    </a>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between rounded-xl bg-bg px-4 py-3.5">
      <span className="text-[15px] text-sub">{label}</span>
      <span className="tnum text-[18px] font-extrabold text-ink">{value}</span>
    </div>
  )
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3 rounded-2xl bg-bg p-4">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-[14px] font-extrabold text-brand">
        {n}
      </span>
      <div>
        <p className="text-[16px] font-bold text-ink">{title}</p>
        <p className="mt-0.5 text-[14px] leading-relaxed text-sub">{children}</p>
      </div>
    </li>
  )
}
