import { useEffect, useState } from 'react'
import { ChevronRight, Pause, Play } from 'lucide-react'
import { ONETEAM_URL } from './CalcShell'
import { oneteamHidden } from '../lib/groble'

/**
 * 부부들이 실제로 하는 고민 (결영이네 문구, 2026-10-23). [대괄호] 안은 금색.
 * 같은 고민을 두 모양으로 보여준다 (2026-10-24) — 오른쪽이 비어 보이지 않게:
 * - lines: 원문 그대로, 큰 글씨 가운데
 * - talk: 부부 대화 말풍선
 * ('원팀에선' 답을 붙인 모양도 있었는데 글자가 많아 안 읽혀서 뺐다)
 */
export interface OneTeamPain {
  lines: string[]
  talk: { who: '아내' | '남편'; text: string }[]
}

export const ONETEAM_PAINS: OneTeamPain[] = [
  {
    lines: ['남들은 [생활비 250] 쓴다는데', '우리가 많이 쓰는 건지', '아닌지를 모르겠다'],
    talk: [
      { who: '아내', text: '남들은 [생활비 250] 쓴다는데' },
      { who: '남편', text: '우리가 많이 쓰는 건가?' },
      { who: '아내', text: '모르겠어… 비교할 데가 없어' },
    ],
  },
  {
    lines: ['통장 합치라는 말은', '들었는데 [세금 얘긴]', '아무도 안 해준다'],
    talk: [
      { who: '아내', text: '통장 합치면 [세금폭탄] 맞는대' },
      { who: '남편', text: '엥? 진짜? 내 친구는 괜찮다던데?' },
      { who: '아내', text: '어떡하지' },
    ],
  },
  {
    lines: ['애 낳으면 한 명은 쉬어야 하는데', '그때 [뭘로 버틸지]', '계산이 안 선다'],
    talk: [
      { who: '아내', text: '애 낳으면 한 명은 쉬어야 하잖아' },
      { who: '남편', text: '그때 [뭘로 버티지?]' },
      { who: '아내', text: '계산이 안 서…' },
    ],
  },
  {
    lines: ['집이든 주식이든', '한 사람만 알아보고,', '[한 사람은 불안하다]'],
    talk: [
      { who: '남편', text: '집이랑 주식은 내가 알아볼게' },
      { who: '아내', text: '응… 근데 [나는 그게 더 불안해]' },
      { who: '남편', text: '왜?' },
    ],
  },
]

export type OneTeamVariant = 'lines' | 'talk'
const VARIANTS: OneTeamVariant[] = ['lines', 'talk']
/** 모양마다 높이를 고정해 둔다 — 3초마다 바뀌어도 아래 버튼이 들썩이지 않게 */
const HEIGHT: Record<OneTeamVariant, string> = {
  lines: 'h-[84px]',
  talk: 'h-[188px]',
}

const EVERY_MS = 3000
const plain = (line: string) => line.replace(/[[\]]/g, '')

/** '남들은 [생활비 250] 쓴다는데' → 대괄호 안만 금색 */
function Gold({ text }: { text: string }) {
  return (
    <>
      {text.split(/[[\]]/).map((part, n) =>
        n % 2 === 1 ? (
          <span key={n} className="text-[#FFD66B]">
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </>
  )
}

/**
 * 원팀프로젝트 카드 — 고민이 3초마다 바뀐다. 모양(원문·대화)은 들어올 때마다 랜덤.
 * "부부가 한 팀으로 재테크" 같은 설명보다, 읽는 사람이 "어 우리 얘기네" 하는 고민을 먼저 보여준다.
 * 어두운 바탕 + 인스타 스토리처럼 차오르는 막대 (2026-10-24).
 */
function OneTeamCardView({
  onStory,
  variant: fixed,
  square,
}: {
  onStory: () => void
  /** 칼럼·자료 글 아래 — 전자책 배너와 맞춰 각진 직사각형 (2026-12-15 결영) */
  square?: boolean
  /** 테스트·미리보기용 — 없으면 랜덤 */
  variant?: OneTeamVariant
}) {
  const [variant] = useState<OneTeamVariant>(
    () => fixed ?? VARIANTS[Math.floor(Math.random() * VARIANTS.length)],
  )
  const [i, setI] = useState(0)
  // 저절로 넘어가는 걸 멈출 수 있게 (사용성 점검 3순위, 2026-12-08) — 움직임 줄이기 설정이면 처음부터 멈춤
  const [paused, setPaused] = useState(
    () =>
      typeof window !== 'undefined' &&
      !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  )
  useEffect(() => {
    if (paused) return
    const t = setInterval(() => setI((n) => (n + 1) % ONETEAM_PAINS.length), EVERY_MS)
    return () => clearInterval(t)
  }, [paused])
  const pain = ONETEAM_PAINS[i]

  return (
    <section
      aria-label="원팀프로젝트"
      className={`relative overflow-hidden bg-ink px-5 pb-5 pt-4 text-white ${square ? 'rounded-[4px]' : 'rounded-card shadow-card'}`}
    >
      {/* 큰 따옴표 — 이 문장들이 '누군가의 말'이라는 느낌 */}
      <span
        aria-hidden
        className="pointer-events-none absolute right-3 top-9 font-serif text-[110px] leading-[0.8] text-white/[0.06]"
      >
        ”
      </span>

      {/* 스토리 막대 — 지난 건 꽉, 지금 건 3초 동안 차오른다. 오른쪽 버튼으로 멈춤·다시 */}
      <div className="flex items-center gap-2">
        <div aria-hidden className="flex flex-1 gap-1">
          {ONETEAM_PAINS.map((_, n) => (
            <span key={n} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/20">
              {n < i && <span className="block h-full w-full bg-white/80" />}
              {n === i &&
                (paused ? (
                  <span className="block h-full w-full bg-white" />
                ) : (
                  <span key={i} className="block h-full animate-story-fill bg-white" />
                ))}
            </span>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setPaused((v) => !v)}
          aria-label={paused ? '고민 문장 다시 넘기기' : '고민 문장 멈추기'}
          className="relative z-10 -my-2 -mr-2 flex h-8 w-8 shrink-0 items-center justify-center text-white/60 active:text-white"
        >
          {paused ? <Play size={14} /> : <Pause size={14} />}
        </button>
      </div>

      {/* 화면 읽기 프로그램엔 넷 다 한 번에 — 3초마다 읽어 주면 시끄럽다 */}
      <ul className="sr-only">
        {ONETEAM_PAINS.map((p) => (
          <li key={p.lines[0]}>{p.lines.map(plain).join(' ')}</li>
        ))}
      </ul>

      <div aria-hidden className={`mt-5 overflow-hidden ${HEIGHT[variant]}`}>
        <div key={i} className="animate-fade-up">
          {variant === 'lines' && (
            <p className="text-center text-[18px] font-extrabold leading-[28px]">
              {pain.lines.map((line) => (
                <span key={line} className="block">
                  <Gold text={line} />
                </span>
              ))}
            </p>
          )}

          {variant === 'talk' && (
            <div className="space-y-2">
              {pain.talk.map((t, n) => {
                const right = t.who === '남편'
                // 이름은 말하는 사람이 바뀔 때만
                const showWho = n === 0 || pain.talk[n - 1].who !== t.who
                return (
                  <div key={n} className={right ? 'text-right' : 'text-left'}>
                    {showWho && <p className="mx-1 mb-0.5 text-[11px] text-white/50">{t.who}</p>}
                    <span
                      className={`inline-block max-w-[85%] rounded-2xl px-3.5 py-2 text-left text-[14.5px] font-bold ${
                        right ? 'rounded-tr-md bg-brand' : 'rounded-tl-md bg-white/[0.12]'
                      }`}
                    >
                      <Gold text={t.text} />
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      <p
        className={`mt-5 border-t border-white/10 pt-4 text-[14px] leading-relaxed text-white/65 ${
          variant === 'lines' ? 'text-center' : ''
        }`}
      >
        이런 고민이라면, <b className="font-bold text-white">같은 고민을 하는 부부들과 함께</b>{' '}
        공부해요.
      </p>
      <a
        href={ONETEAM_URL}
        target="_blank"
        rel="noopener noreferrer"
        className={`mt-4 flex w-full items-center justify-center gap-1 bg-white py-3.5 text-[15px] font-bold text-ink active:bg-white/90 ${square ? 'rounded-[3px]' : 'rounded-btn'}`}
      >
        원팀프로젝트 보러가기
        <ChevronRight size={17} />
      </a>
      <button
        onClick={onStory}
        className="mt-3 flex w-full items-center justify-center gap-0.5 text-[13px] font-bold text-white/60 active:text-white"
      >
        7기 부부들은 이렇게 하고 있어요
        <ChevronRight size={15} />
      </button>
    </section>
  )
}

/** 아이폰 앱에서는 보이지 않는다 (lib/groble.ts oneteamHidden) */
export default function OneTeamCard(props: Parameters<typeof OneTeamCardView>[0]) {
  if (oneteamHidden()) return null
  return <OneTeamCardView {...props} />
}
