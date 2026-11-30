import { useState, type ReactNode } from 'react'
import { Check, Link2, Share2 } from 'lucide-react'
import { shareText } from '../lib/native'

/**
 * 글 맨 끝 '공유하기' 줄 (2026-12-01 결영: "어피티는 어떻게 공유되는지 확인하고 따라해").
 * 어피티는 글 아래에 공유하기 + SNS 버튼을 두고, 주소는 # 없는 글 주소라 어디에 붙여도 그 글 카드가 뜬다.
 * 우리 화면 주소는 moabuli.com/#/… 라 주소창에서 복사하면 카톡이 앱 기본 카드를 띄운다 —
 * 그래서 여기 버튼은 늘 # 없는 주소(moabuli.com/column/1638)를 내보낸다.
 */
export default function ShareBar({ url, title }: { url: string; title: string }) {
  const [copied, setCopied] = useState(false)
  const enc = encodeURIComponent
  const copy = () =>
    navigator.clipboard
      ?.writeText(url)
      .then(() => {
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      })
      .catch(() => undefined)
  const share = () =>
    void shareText({ title, text: title, url }).then((r) => {
      if (r === 'copied') {
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      }
    })

  return (
    <section
      aria-label="이 글 공유하기"
      className="rounded-card bg-card px-5 py-5 shadow-card lg:flex lg:items-center lg:justify-between lg:px-8"
    >
      <div>
        <p className="text-[16px] font-extrabold text-ink">이 글 공유하기</p>
        <p className="mt-0.5 text-[13px] text-cap">
          {copied
            ? '주소를 복사했어요. 톡방에 붙여 넣어 주세요'
            : '톡방에 붙이면 이 글 카드로 떠요'}
        </p>
      </div>
      <div className="mt-4 flex gap-2.5 lg:mt-0">
        <Btn label="공유" onClick={share} className="bg-[#FEE500] text-[#191919]">
          <Share2 size={19} />
        </Btn>
        <Btn label={copied ? '복사됨' : '링크 복사'} onClick={copy} className="bg-ink text-white">
          {copied ? <Check size={19} /> : <Link2 size={19} />}
        </Btn>
        <Btn
          label="스레드"
          href={`https://www.threads.net/intent/post?text=${enc(`${title}\n${url}`)}`}
          className="bg-black text-white"
        >
          <span className="text-[19px] font-bold leading-none">@</span>
        </Btn>
        <Btn
          label="페이스북"
          href={`https://www.facebook.com/sharer/sharer.php?u=${enc(url)}`}
          className="bg-[#1877F2] text-white"
        >
          <span className="text-[20px] font-extrabold leading-none">f</span>
        </Btn>
        <Btn
          label="X"
          href={`https://twitter.com/intent/tweet?text=${enc(title)}&url=${enc(url)}`}
          className="bg-[#0F1419] text-white"
        >
          <span className="text-[17px] font-extrabold leading-none">X</span>
        </Btn>
      </div>
    </section>
  )
}

function Btn({
  label,
  onClick,
  href,
  className,
  children,
}: {
  label: string
  onClick?: () => void
  href?: string
  className: string
  children: ReactNode
}) {
  const inner = (
    <>
      <span
        className={`flex h-11 w-11 items-center justify-center rounded-full ${className}`}
        aria-hidden
      >
        {children}
      </span>
      <span className="mt-1 text-[11.5px] font-semibold text-sub">{label}</span>
    </>
  )
  const cls = 'flex w-[52px] flex-col items-center active:opacity-70'
  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cls} aria-label={label}>
      {inner}
    </a>
  ) : (
    <button onClick={onClick} className={cls} aria-label={label}>
      {inner}
    </button>
  )
}
