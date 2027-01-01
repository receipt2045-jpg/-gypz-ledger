import { useMemo, useState } from 'react'
import AmountInput from '../components/AmountInput'
import { Chips, Field, Row } from '../components/CalcFields'
import ShareArticle, { ShareHero, ShareSection } from '../components/ShareArticle'
import { abbreviateKRW, formatComma } from '../lib/format'
import {
  DEFAULT_HAPPY,
  happyClosed,
  HAPPY_NOTICE_URL,
  HAPPY_SAVE_KEY,
  computeHappy,
  familySize,
  readHappyInput,
  type Babies,
  type HappyInput,
  type Who,
} from '../lib/happyHouse'

const won = (n: number) => `${formatComma(Math.round(n))}원`

const PASSBOOK: Record<Who, string> = {
  youth: '입주 전까지 가입하면 돼요',
  newly: '부부 중 한 명만 입주 전까지 가입하면 돼요. 한부모 가족은 본인이 가입해야 해요',
  student: '없어도 돼요',
  senior: '없어도 돼요',
}
const INCOME_HINT: Record<Who, string> = {
  youth: '세대주면 같이 사는 가족 소득까지 더해요',
  newly: '부부 소득을 더해요',
  student: '본인과 부모님 소득을 더해요',
  senior: '같은 세대 가족 소득을 더해요',
}

/**
 * 행복주택 소득 계산기 (2027-01-01) — 로그인 없이 열리는 공개 자료.
 * 돼지툰 「행복주택」 마지막 장 "계산기에 소득 넣어보세요"로 받은 링크가 오는 자리.
 */
export default function HappyHouse() {
  const [v, setV] = useState<HappyInput>(readHappyInput)
  const set = (patch: Partial<HappyInput>) => {
    const next = { ...v, ...patch }
    setV(next)
    try {
      localStorage.setItem(HAPPY_SAVE_KEY, JSON.stringify(next))
    } catch {
      // 저장이 막힌 브라우저 — 다음에 다시 넣으면 된다
    }
  }
  const r = useMemo(() => computeHappy(v), [v])
  const closed = happyClosed()
  const single = v.who === 'youth' && v.alone
  const people = familySize(v)
  const min = v.who === 'newly' ? 2 : 1

  return (
    <ShareArticle
      kind="calc"
      hero={
        <ShareHero
          kicker="모아불리 행복주택"
          title={
            <>
              SH 행복주택,
              <br />
              우리 집 소득으로 될까?
            </>
          }
          lead={
            <>
              한 달 소득을 넣으면
              <br />
              {closed ? (
                <>
                  <b>지난 모집(2026년 3차) 기준</b>으로 미리 가늠해 봐요.
                </>
              ) : (
                <>
                  <b>2026년 3차 모집 소득 기준</b>에 드는지 바로 나와요.
                </>
              )}
            </>
          }
        />
      }
      side={
        <ShareSection no={1} title="내 조건 넣기">
          <div className="space-y-5">
            {closed && (
              <p role="alert" className="rounded-xl bg-bg px-4 py-3 text-[13.5px] font-bold leading-relaxed text-danger">
                접수는 2027년 1월 13일에 끝났어요. 다음 모집은 기준이 달라질 수 있어요.
              </p>
            )}
            <Chips<Who>
              label="누구로 신청하나요?"
              value={v.who}
              wrap
              options={[
                ['youth', '청년'],
                ['newly', '신혼부부'],
                ['student', '대학생'],
                ['senior', '고령자'],
              ]}
              onChange={(who) => set({ who })}
            />
            {v.who === 'youth' && (
              <Chips<'y' | 'n'>
                label="세대주이면서 같이 사는 가족이 있나요?"
                hint="혼자 살거나 부모님 세대에 들어가 있으면 내 소득만 봐요"
                value={v.alone ? 'n' : 'y'}
                options={[
                  ['n', '아니요'],
                  ['y', '네'],
                ]}
                onChange={(x) => set({ alone: x === 'n' })}
              />
            )}
            {!single && (
              <div>
                <p className="text-[14px] font-semibold text-ink">가구원 수</p>
                <p className="mt-0.5 text-[12.5px] text-cap">배 속 아기도 한 명으로 세요</p>
                <div className="mt-1.5 flex items-center justify-between rounded-btn border border-line bg-white px-2">
                  <button
                    type="button"
                    aria-label="가구원 한 명 빼기"
                    disabled={people <= min}
                    onClick={() => set({ people: people - 1 })}
                    className="h-12 w-12 text-[22px] font-bold text-sub disabled:opacity-30"
                  >
                    −
                  </button>
                  <span className="tnum text-[17px] font-semibold text-ink" aria-live="polite">
                    {people}명
                  </span>
                  <button
                    type="button"
                    aria-label="가구원 한 명 더하기"
                    disabled={people >= 8}
                    onClick={() => set({ people: people + 1 })}
                    className="h-12 w-12 text-[22px] font-bold text-sub disabled:opacity-30"
                  >
                    +
                  </button>
                </div>
              </div>
            )}
            {v.who === 'newly' && (
              <Chips<'y' | 'n'>
                label="맞벌이인가요?"
              hint="둘 다 근로소득이나 사업소득이 있을 때예요"
                value={v.dual ? 'y' : 'n'}
                options={[
                  ['n', '외벌이'],
                  ['y', '맞벌이'],
                ]}
                onChange={(x) => set({ dual: x === 'y' })}
              />
            )}
            {!single && v.who !== 'student' && (
              <Chips<Babies>
                label="2023년 3월 28일 이후 태어난 자녀"
                hint="배 속 아기도 세요. 한 명이어도 그 전에 태어난 자녀가 더 있으면 ‘2명 이상’을 고르세요"
                value={v.babies}
                options={[
                  ['0', '없음'],
                  ['1', '1명'],
                  ['2', '2명 이상'],
                ]}
                onChange={(babies) => set({ babies })}
              />
            )}
            <Field label="한 달 소득" hint="세금 떼기 전">
              <AmountInput man ariaLabel="한 달 소득" value={v.income} onChange={(income) => set({ income })} />
              <p className="mt-1.5 text-[12.5px] text-cap">
                {single ? '내 소득만 넣으면 돼요' : INCOME_HINT[v.who]}
              </p>
            </Field>
            <button
              type="button"
              onClick={() => set(DEFAULT_HAPPY)}
              className="w-full py-2 text-center text-[13px] text-cap underline underline-offset-2"
            >
              처음부터 다시 넣기
            </button>
          </div>
        </ShareSection>
      }
      sources={
        <>
          <p className="font-semibold text-sub">계산 기준 (2026년 12월 23일 공고)</p>
          <ul className="mt-1.5 space-y-1">
            <li>
              · 접수 일정:{' '}
              <a href={HAPPY_NOTICE_URL} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                SH 2026년 3차 행복주택 공고
              </a>
            </li>
            <li>· 소득은 공고문 18쪽, 총자산은 19쪽, 자동차는 20쪽 금액이에요</li>
            <li>· 1명 가구는 20%포인트, 2명 가구는 10%포인트 높은 기준이 이미 들어 있어요</li>
          </ul>
          <p className="mt-3">
            소득은 SH가 전산으로 조회한 금액으로 봐서 넣은 숫자와 다를 수 있어요. 나이, 무주택, 혼인 기간
            같은 조건도 있으니 신청하기 전에 공고문을 꼭 확인해 주세요. 문의는 1600-3456이에요.
          </p>
        </>
      }
    >
      <ShareSection no={2} title="소득 기준에 들까">
        <div className="rounded-2xl bg-[#F2F7FF] px-5 py-5 text-center" aria-live="polite">
          <p className="text-[14px] font-bold text-sub">
            {r.people}명 가구 한 달 소득 기준
          </p>
          <p className="tnum mt-1 text-[30px] font-extrabold text-brand">{won(r.limit)} 이하</p>
          {v.income > 0 ? (
            <>
              <p className={`mt-2 text-[17px] font-extrabold ${r.ok ? 'text-ink' : 'text-danger'}`}>
                {r.ok ? '소득 기준 안에 들어요' : '소득 기준을 넘어요'}
              </p>
              <p className="tnum mt-1 text-[13.5px] text-sub">
                {r.ok ? `기준까지 ${won(r.left)} 남아요` : `기준보다 ${won(-r.left)} 많아요`}
              </p>
            </>
          ) : (
            <p className="mt-2 text-[15px] text-sub">한 달 소득을 넣으면 답이 나와요</p>
          )}
        </div>
        {r.plus > 0 && (
          <p className="mt-3 text-[13px] leading-relaxed text-cap">
            맞벌이나 자녀 조건으로 기준이 {r.plus}%포인트 올라갔어요.
          </p>
        )}
      </ShareSection>

      <ShareSection no={3} title="소득 말고 같이 보는 것">
        <div className="space-y-3 rounded-2xl bg-bg p-4">
          <Row label="총자산">{abbreviateKRW(r.asset)} 이하</Row>
          <Row label="자동차">{r.car === 0 ? '없어야 해요' : `${abbreviateKRW(r.car)} 이하`}</Row>
          <Row label="집">{v.who === 'youth' || v.who === 'student' ? '본인이 무주택' : '세대 모두 무주택'}</Row>
        </div>
        <p className="mt-3 text-[14px] leading-relaxed text-sub">
          <b className="text-ink">청약통장</b>은 {PASSBOOK[v.who]}.
        </p>
      </ShareSection>

      <ShareSection no={4} title={closed ? '지난 모집 날짜' : '신청 날짜'}>
        <div className="space-y-3 rounded-2xl bg-bg p-4">
          <Row label="인터넷 접수 시작">1월 11일(월) 오전 10시</Row>
          <Row label="인터넷 접수 마감">1월 13일(수) 오후 5시</Row>
          <Row label="서류 낼 사람 발표">1월 26일(화)</Row>
          <Row label="당첨자 발표">5월 28일(금) 예정</Row>
        </div>
        <p className="mt-3 text-[13px] leading-relaxed text-cap">
          방문 접수(1월 12~13일)는 인터넷 신청이 어려운 고령자, 장애인 등만 할 수 있어요.
        </p>
        <a
          href={HAPPY_NOTICE_URL}
          target="_blank"
          rel="noreferrer"
          className="mt-4 block rounded-btn bg-brand py-3.5 text-center text-[15px] font-bold text-white"
        >
          SH 공고 보기
        </a>
      </ShareSection>
    </ShareArticle>
  )
}
