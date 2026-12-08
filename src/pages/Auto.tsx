import type { ReactNode } from 'react'
import ShareArticle, { ShareHero, ShareSection } from '../components/ShareArticle'

/**
 * 육아하면서 만든 AI 자동화 구조 (2026-11-30) — 로그인 없이 열리는 공개 페이지.
 * 릴스 「애 보면서 돈 벌고 싶다」 댓글로 받은 링크가 오는 자리. 끝에 AI 자동화반 신청서(탈리).
 * 결영이네가 실제로 돌리는 구조만 적는다. 명령어·설정·토큰은 자동화반 안에서만(여기엔 안 씀).
 */
const APPLY = 'https://tally.so/r/gbGZKO'

export default function Auto() {
  return (
    <ShareArticle
      kind="guide"
      toc={[
        { no: 1, title: '한눈에 보기' },
        { no: 2, title: '구조 그림' },
        { no: 3, title: '결영이네 하루' },
        { no: 4, title: 'AI한테 넘긴 것, 내가 하는 것' },
        { no: 5, title: 'AI 자동화반 신청' },
      ]}
      hero={
        <ShareHero
          kicker="모아불리 AI 자동화"
          title={
            <>
              애 보면서 만든
              <br />
              콘텐츠 자동화 구조
            </>
          }
          lead={
            <>
              새벽에 한 줄 보내고 자면,{' '}
              <b className="font-bold text-[#FFD66B]">아침에 초안이 와 있어요.</b>
              <br />
              결영이네가 육아하면서 실제로 돌리는 구조 그대로예요.
            </>
          }
        />
      }
      sources={
        <>
          <p className="font-semibold text-sub">알아 둘 것</p>
          <ul className="mt-1.5 space-y-1">
            <li>· 결영이네가 지금 쓰는 구조를 11월 30일 기준으로 정리했어요.</li>
            <li>
              · 인스타 업로드는 일부러 자동으로 안 해요. 마지막 확인과 올리기는 결영이가 직접 해요.
            </li>
            <li>· 명령어와 설정 방법은 AI 자동화반에서 같이 해요.</li>
          </ul>
        </>
      }
    >
      {/* ── 1. 한눈에 */}
      <ShareSection no={1} title="한눈에 보기">
        <div className="grid grid-cols-3 gap-2 text-center">
          <Stat big="한 줄" small="내가 보내는 것" />
          <Stat big="자는 동안" small="AI가 만드는 시간" />
          <Stat big="아침" small="초안 도착" best />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Shot file="reel-thumb" alt="애 보면서 돈 벌고 싶다면? 썸네일" caption="이 릴스 썸네일도" />
          <Shot
            file="reel-frame"
            alt="그게 영상 초안이 돼서 자막이 들어간 릴스 화면"
            caption="자막·장면·목소리까지 AI가"
          />
        </div>
        <div className="mt-4 rounded-2xl bg-ink px-5 py-4 text-white">
          <p className="text-[18px] font-extrabold leading-snug">
            편집이 제일 싫었던 사람이 만든 구조예요
          </p>
          <p className="mt-1.5 text-[14px] leading-relaxed text-white/75">
            올해 3월부터 AI한테 하나씩 넘겼어요. 지금은 릴스 편집이랑 인스타툰, 주제 찾기까지
            맡겨요. 꼭 결제하는 AI 구독은 Claude 하나예요.
          </p>
        </div>
      </ShareSection>

      {/* ── 2. 구조 */}
      <ShareSection no={2} title="구조 그림">
        <div className="space-y-2">
          <Box
            n="입구"
            title="폰으로 한 줄"
            body="떠오른 썰, 저장한 릴스 링크를 텔레그램 봇에 공유해요. 뒤에 '릴스', '툰'만 붙이면 뭘 만들지 알아들어요."
          />
          <Arrow />
          <Box
            n="공장"
            title="AI가 서버에서 만들기"
            body="노트북이 꺼져 있어도 돌아가요. 30분마다 받은함을 보고 대본·자막·장면·목소리·그림을 만들어요."
            best
          />
          <Arrow />
          <Box
            n="출구"
            title="텔레그램으로 도착"
            body="인스타툰, 주제·아이디어, 카드뉴스·릴스, 알림 방으로 나눠서 와요. 영상·썸네일·캡션이 한 세트로요."
          />
        </div>
        <p className="mt-3 text-[14px] leading-relaxed text-sub">
          고칠 게 있으면 그 메시지에 답장으로 &lsquo;원본 화질로&rsquo;, &lsquo;자막 살짝 위로&rsquo;처럼
          보내요. 고친 게 다시 와요.
        </p>
      </ShareSection>

      {/* ── 3. 하루 */}
      <ShareSection no={3} title="결영이네 하루">
        <ol className="space-y-3">
          <Time t="새벽" title="깨면 아이디어 한 줄">
            릴스 보다 잠드는 대신 생각난 걸 봇에 보내고 다시 자요.
          </Time>
          <Time t="6:30" title="사진함 정리">
            올려 둔 사진에 무슨 장면인지, 얼굴이 나오는지 AI가 적어 둬요.
          </Time>
          <Time t="7:30" title="아침 브리핑">
            오늘 할 일이랑 밤사이 들어온 것들을 한 번에 받아요.
          </Time>
          <Time t="월·수·금" title="주제 레이더">
            유튜브·네이버에서 요즘 잘되는 주제 6개를 찾아와요.
          </Time>
          <Time t="틈틈이" title="확인하고 올리기">
            애 낮잠 잘 때 초안 보고, 고칠 건 답장, 괜찮으면 올려요.
          </Time>
        </ol>
      </ShareSection>

      {/* ── 4. 나누기 */}
      <ShareSection no={4} title="AI한테 넘긴 것, 내가 하는 것">
        <div className="grid grid-cols-2 gap-2">
          <List
            title="AI한테 넘긴 것"
            items={[
              '릴스 편집(자막·장면·효과음)',
              '결영이네 목소리 입히기',
              '인스타툰 그림·글자',
              '카드뉴스',
              '요즘 뜨는 주제 찾기',
              '촬영 영상 폴더 정리',
            ]}
            best
          />
          <List
            title="내가 하는 것"
            items={['우리 집 썰 고르기', '초안 확인·고칠 곳 답장', '인스타에 올리기', '댓글 답하기']}
          />
        </div>
        <p className="mt-3 text-[14px] leading-relaxed text-sub">
          썰은 AI가 대신 못 만들어요. 우리 집에서 진짜 있었던 일이라 반응이 와요. 나머지 손 많이 가는
          일만 넘겼어요.
        </p>
      </ShareSection>

      {/* ── 5. 신청 */}
      <ShareSection no={5} title="AI 자동화반 신청">
        <div className="rounded-2xl bg-[#F2F7FF] p-5">
          <p className="text-[19px] font-extrabold leading-snug text-ink">
            이 구조, 내 계정에 같이 만들어요
          </p>
          <p className="mt-2 text-[15px] leading-relaxed text-sub">
            돈 아끼는 법 말고 시간 아끼는 법을 알려드리려고요. 4주 동안 주 3시간쯤, 1기는 소수로
            해요.
          </p>
          <ul className="mt-3 space-y-1 text-[14px] leading-relaxed text-ink">
            <li>· 지금 계정을 운영하고 있는 분</li>
            <li>· PC가 있는 분 (1기는 윈도우 권장)</li>
            <li>· Claude 유료 구독을 직접 결제할 수 있는 분</li>
          </ul>
          <a
            href={APPLY}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 flex w-full items-center justify-center rounded-2xl bg-brand px-5 py-4 text-[17px] font-extrabold text-white"
          >
            AI 자동화반 신청서 쓰기 →
          </a>
          <p className="mt-2 text-center text-[13px] text-sub">질문 10개, 2분이면 끝나요</p>
        </div>
      </ShareSection>
    </ShareArticle>
  )
}

function Stat({ big, small, best = false }: { big: string; small: string; best?: boolean }) {
  return (
    <div className={`rounded-2xl px-2 py-3.5 ${best ? 'bg-[#F2F7FF]' : 'bg-bg'}`}>
      <p className={`text-[19px] font-extrabold ${best ? 'text-brand' : 'text-ink'}`}>{big}</p>
      <p className="mt-0.5 text-[12px] leading-snug text-sub">{small}</p>
    </div>
  )
}

function Shot({ file, alt, caption }: { file: string; alt: string; caption: string }) {
  return (
    <figure>
      <img
        src={`/share/auto/${file}.webp`}
        alt={alt}
        loading="lazy"
        className="w-full rounded-xl border border-line bg-white"
      />
      <figcaption className="mt-1.5 text-center text-[13px] leading-snug text-sub">
        {caption}
      </figcaption>
    </figure>
  )
}

function Box({ n, title, body, best = false }: { n: string; title: string; body: string; best?: boolean }) {
  return (
    <div className={`rounded-2xl p-4 ${best ? 'bg-[#F2F7FF]' : 'bg-bg'}`}>
      <p className="text-[12px] font-bold text-brand">{n}</p>
      <p className="mt-0.5 text-[17px] font-extrabold text-ink">{title}</p>
      <p className="mt-1 text-[14px] leading-relaxed text-sub">{body}</p>
    </div>
  )
}

function Arrow() {
  return <p className="text-center text-[18px] leading-none text-sub">↓</p>
}

function Time({ t, title, children }: { t: string; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3 rounded-2xl bg-bg p-4">
      <span className="flex h-7 min-w-[52px] shrink-0 items-center justify-center rounded-full bg-white px-2 text-[13px] font-extrabold text-brand">
        {t}
      </span>
      <div>
        <p className="text-[16px] font-bold text-ink">{title}</p>
        <p className="mt-0.5 text-[14px] leading-relaxed text-sub">{children}</p>
      </div>
    </li>
  )
}

function List({ title, items, best = false }: { title: string; items: string[]; best?: boolean }) {
  return (
    <div className={`rounded-2xl p-4 ${best ? 'bg-[#F2F7FF]' : 'bg-bg'}`}>
      <p className={`text-[15px] font-extrabold ${best ? 'text-brand' : 'text-ink'}`}>{title}</p>
      <ul className="mt-2 space-y-1.5 text-[14px] leading-snug text-ink">
        {items.map((s) => (
          <li key={s}>· {s}</li>
        ))}
      </ul>
    </div>
  )
}
