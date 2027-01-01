import { useState, type ReactNode } from 'react'
import type { ShareItem } from '../lib/shares'
import { smallThumbOf, thumbOf } from '../lib/thumbs'

/**
 * 자료 표지 그림 (2026-11-30 결영: "쓸 사진이 없으면 이모티콘이라도 귀엽게").
 * 결영이 보낸 참고 그림처럼 — 연한 색, 둥근 갈색 테두리, 점 눈·볼터치·작은 웃음.
 * 사진이 생기면 표지만 사진으로 바꾸면 된다. 새 자료는 artOf가 주제·그림 글자로 알아서 고른다.
 */
export type ArtKind =
  | 'calendar'
  | 'basket'
  | 'bowl'
  | 'tooth'
  | 'hearts'
  | 'cup'
  | 'chart'
  | 'bag'
  | 'baby'
  | 'piggy'
  | 'coin'
  | 'key'
  | 'house'
  | 'bottle'
  | 'robot'
  | 'paper'
  | 'money'
  | 'building'
  | 'news'
  | 'star'

const LINE = '#6B5B53'
const EYE = '#3E3330'
const BLUSH = '#F4A0A0'
const C = {
  cream: '#FFF8EC',
  white: '#FFFFFF',
  pink: '#F9C4C4',
  peach: '#FAD2B4',
  yellow: '#FBE3A1',
  mint: '#C6E8D0',
  blue: '#C7DEF5',
  lavender: '#DCD2F2',
  brown: '#D9B48F',
}

/** 점 눈 · 볼터치 · 작은 웃음 */
function Face({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g>
      <ellipse
        cx={x - 17 * s}
        cy={y + 6 * s}
        rx={4.2 * s}
        ry={2.8 * s}
        fill={BLUSH}
        opacity={0.6}
        stroke="none"
      />
      <ellipse
        cx={x + 17 * s}
        cy={y + 6 * s}
        rx={4.2 * s}
        ry={2.8 * s}
        fill={BLUSH}
        opacity={0.6}
        stroke="none"
      />
      <ellipse cx={x - 9 * s} cy={y} rx={2.6 * s} ry={3.2 * s} fill={EYE} stroke="none" />
      <ellipse cx={x + 9 * s} cy={y} rx={2.6 * s} ry={3.2 * s} fill={EYE} stroke="none" />
      <path
        d={`M${x - 4 * s} ${y + 4 * s} Q${x} ${y + 8.5 * s} ${x + 4 * s} ${y + 4 * s}`}
        fill="none"
        stroke={EYE}
        strokeWidth={1.8 * s}
        strokeLinecap="round"
      />
    </g>
  )
}

const ART: Record<ArtKind, ReactNode> = {
  calendar: (
    <>
      <rect x="20" y="30" width="80" height="70" rx="14" fill={C.cream} />
      <path d="M20 54 V44 a14 14 0 0 1 14-14 h52 a14 14 0 0 1 14 14 V54 Z" fill={C.pink} />
      <rect x="37" y="20" width="7" height="18" rx="3.5" fill={LINE} stroke="none" />
      <rect x="76" y="20" width="7" height="18" rx="3.5" fill={LINE} stroke="none" />
      <Face x={60} y={76} />
    </>
  ),
  basket: (
    <>
      <path d="M38 46 q6-18 24-16 q16 2 20 16 Z" fill={C.blue} />
      <path d="M26 56 H94 L87 95 a8 8 0 0 1-8 7 H41 a8 8 0 0 1-8-7 Z" fill={C.peach} />
      <rect x="18" y="44" width="84" height="14" rx="7" fill={C.brown} />
      <Face x={60} y={78} />
    </>
  ),
  bowl: (
    <>
      <path d="M28 60 q2-28 32-28 q30 0 32 28 Z" fill={C.white} />
      <path d="M18 60 H102 Q102 100 60 100 Q18 100 18 60 Z" fill={C.pink} />
      <Face x={60} y={76} />
    </>
  ),
  tooth: (
    <>
      <path
        d="M34 30 q13-9 26 0 q13-9 26 0 q12 10 6 34 q-4 18-9 32 q-3 8-8 0 q-4-14-15-14 q-11 0-15 14 q-5 8-8 0 q-5-14-9-32 q-6-24 6-34 Z"
        fill={C.white}
      />
      <Face x={60} y={54} />
      <path d="M96 22 l3 7 l7 3 l-7 3 l-3 7 l-3-7 l-7-3 l7-3 Z" fill={C.yellow} />
    </>
  ),
  hearts: (
    <>
      <path
        d="M44 52 C38 40 18 42 20 58 C22 72 44 84 44 88 C44 84 66 72 68 58 C70 42 50 40 44 52 Z"
        fill={C.pink}
      />
      <path
        d="M78 58 C73 48 56 50 58 63 C60 75 78 85 78 88 C78 85 96 75 98 63 C100 50 83 48 78 58 Z"
        fill={C.peach}
      />
      <Face x={44} y={62} s={0.75} />
      <Face x={78} y={67} s={0.65} />
    </>
  ),
  cup: (
    <>
      <path d="M48 22 q-6 6 0 12 M62 18 q-6 6 0 12" fill="none" />
      <path d="M86 54 h6 a11 11 0 0 1 0 22 h-6" fill="none" />
      <path d="M28 42 H88 V76 a22 22 0 0 1-22 22 H50 a22 22 0 0 1-22-22 Z" fill={C.cream} />
      <ellipse cx="58" cy="42" rx="30" ry="6" fill={C.brown} />
      <Face x={58} y={70} />
    </>
  ),
  chart: (
    <>
      <rect x="16" y="24" width="88" height="72" rx="14" fill={C.cream} />
      <rect x="56" y="64" width="12" height="20" rx="4" fill={C.mint} />
      <rect x="72" y="52" width="12" height="32" rx="4" fill={C.blue} />
      <rect x="88" y="38" width="12" height="46" rx="4" fill={C.pink} transform="translate(-4 0)" />
      <Face x={36} y={52} s={0.85} />
    </>
  ),
  bag: (
    <>
      <path d="M44 48 v-8 a16 16 0 0 1 32 0 v8" fill="none" />
      <rect x="24" y="44" width="72" height="58" rx="12" fill={C.mint} />
      <Face x={60} y={72} />
    </>
  ),
  baby: (
    <>
      <circle cx="60" cy="64" r="36" fill={C.peach} />
      <path d="M58 28 q10-10 2-18" fill="none" />
      <Face x={60} y={66} s={1.15} />
    </>
  ),
  piggy: (
    <>
      <path d="M34 38 L30 20 L48 30 Z" fill={C.pink} />
      <path d="M86 38 L90 20 L72 30 Z" fill={C.pink} />
      <circle cx="60" cy="62" r="36" fill={C.pink} />
      <rect x="52" y="28" width="16" height="5" rx="2.5" fill={LINE} stroke="none" />
      <circle cx="46" cy="66" r="4.5" fill={BLUSH} stroke="none" opacity={0.75} />
      <circle cx="74" cy="66" r="4.5" fill={BLUSH} stroke="none" opacity={0.75} />
      <ellipse cx="51" cy="56" rx="2.4" ry="3" fill={EYE} stroke="none" />
      <ellipse cx="69" cy="56" rx="2.4" ry="3" fill={EYE} stroke="none" />
      <ellipse cx="60" cy="74" rx="12" ry="8" fill="#F5A9A9" />
      <circle cx="56" cy="74" r="1.8" fill={EYE} stroke="none" />
      <circle cx="64" cy="74" r="1.8" fill={EYE} stroke="none" />
    </>
  ),
  coin: (
    <>
      <circle cx="60" cy="60" r="38" fill={C.yellow} />
      <circle cx="60" cy="60" r="28" fill="none" stroke="#E9C76A" />
      <Face x={60} y={60} />
    </>
  ),
  key: (
    <>
      <rect x="58" y="50" width="46" height="12" rx="6" fill={C.yellow} />
      <rect x="86" y="58" width="7" height="14" rx="3" fill={C.yellow} />
      <rect x="96" y="58" width="7" height="10" rx="3" fill={C.yellow} />
      <circle cx="42" cy="56" r="26" fill={C.yellow} />
      <Face x={42} y={54} s={0.85} />
    </>
  ),
  house: (
    <>
      <path d="M28 58 L60 32 L92 58 V96 a6 6 0 0 1-6 6 H34 a6 6 0 0 1-6-6 Z" fill={C.cream} />
      <path d="M16 60 L60 22 L104 60 L96 67 L60 36 L24 67 Z" fill={C.pink} />
      <rect x="52" y="80" width="16" height="22" rx="5" fill={C.peach} />
      <Face x={60} y={62} s={0.8} />
    </>
  ),
  bottle: (
    <>
      <path d="M50 32 q10-22 20 0" fill={C.peach} />
      <rect x="42" y="30" width="36" height="12" rx="5" fill={C.blue} />
      <rect x="38" y="42" width="44" height="60" rx="16" fill={C.white} />
      <Face x={60} y={70} s={0.9} />
    </>
  ),
  robot: (
    <>
      <path d="M60 36 V24" fill="none" />
      <circle cx="60" cy="20" r="5" fill={C.pink} />
      <rect x="16" y="54" width="10" height="20" rx="5" fill={C.lavender} />
      <rect x="94" y="54" width="10" height="20" rx="5" fill={C.lavender} />
      <rect x="24" y="36" width="72" height="58" rx="20" fill={C.lavender} />
      <rect x="34" y="48" width="52" height="34" rx="12" fill={C.white} />
      <Face x={60} y={62} />
    </>
  ),
  paper: (
    <>
      <path
        d="M32 18 H74 L92 36 V98 a6 6 0 0 1-6 6 H32 a6 6 0 0 1-6-6 V24 a6 6 0 0 1 6-6 Z"
        fill={C.white}
      />
      <path d="M74 18 V36 H92" fill={C.cream} />
      <path d="M38 40 H64 M38 50 H72" fill="none" strokeWidth="3" />
      <Face x={59} y={76} />
    </>
  ),
  money: (
    <>
      <rect
        x="20"
        y="30"
        width="84"
        height="50"
        rx="10"
        fill="#DDF1E3"
        transform="rotate(-8 60 55)"
      />
      <rect x="16" y="40" width="88" height="52" rx="10" fill={C.mint} />
      <circle cx="60" cy="66" r="17" fill="#A9DDB9" />
      <Face x={60} y={64} s={0.75} />
    </>
  ),
  building: (
    <>
      <rect x="34" y="18" width="52" height="86" rx="10" fill={C.blue} />
      <rect x="44" y="66" width="10" height="10" rx="2" fill={C.white} />
      <rect x="66" y="66" width="10" height="10" rx="2" fill={C.white} />
      <rect x="52" y="84" width="16" height="20" rx="4" fill={C.peach} />
      <Face x={60} y={44} s={0.85} />
    </>
  ),
  news: (
    <>
      <rect x="18" y="26" width="84" height="68" rx="12" fill={C.cream} />
      <rect x="28" y="36" width="40" height="9" rx="4" fill={C.pink} stroke="none" />
      <path d="M28 54 H50 M28 64 H46" fill="none" strokeWidth="3" />
      <Face x={76} y={66} s={0.85} />
    </>
  ),
  star: (
    <>
      <path
        d="M60 16 L72 44 L102 46 L79 66 L86 96 L60 80 L34 96 L41 66 L18 46 L48 44 Z"
        fill={C.yellow}
      />
      <Face x={60} y={58} s={0.9} />
    </>
  ),
}

export function CuteArt({ kind, className = '' }: { kind: ArtKind; className?: string }) {
  return (
    <svg
      viewBox="0 0 120 120"
      className={className}
      aria-hidden
      fill="none"
      stroke={LINE}
      strokeWidth={3.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {ART[kind]}
    </svg>
  )
}

const BY_SLUG: Record<string, ArtKind> = {
  meals: 'calendar',
  moraxella: 'basket',
  recipes: 'bowl',
  toothpaste: 'tooth',
  values: 'hearts',
  survey: 'cup',
  cofix: 'chart',
  coupang: 'bag',
  'child-benefit': 'baby',
  'gift-guide': 'piggy',
  gold: 'coin',
  'home-loan': 'key',
  'home-cost': 'house',
  jeonse: 'house',
  'happy-house': 'key',
  'japan-bag': 'bag',
  leave: 'bottle',
  auto: 'robot',
}

const BY_EMOJI: [string, ArtKind][] = [
  ['🏠', 'house'],
  ['🏡', 'house'],
  ['🏘', 'house'],
  ['🏢', 'building'],
  ['🏗', 'building'],
  ['📰', 'news'],
  ['🧾', 'paper'],
  ['📃', 'paper'],
  ['📄', 'paper'],
  ['🗳', 'paper'],
  ['📈', 'chart'],
  ['📉', 'chart'],
  ['📊', 'chart'],
  ['💸', 'money'],
  ['💵', 'money'],
  ['💰', 'money'],
  ['🪙', 'coin'],
  ['🤰', 'baby'],
  ['👶', 'baby'],
  ['🍼', 'bottle'],
  ['🐷', 'piggy'],
  ['🔑', 'key'],
  ['☕', 'cup'],
  ['🛒', 'bag'],
  ['🍚', 'bowl'],
  ['🗓', 'calendar'],
  ['📅', 'calendar'],
  ['🤖', 'robot'],
]

const BY_CATEGORY: Record<string, ArtKind> = {
  내집마련: 'house',
  육아: 'baby',
  짠테크: 'piggy',
  재테크: 'coin',
  집밥: 'bowl',
}

/** 자료 → 그림. slug → 그림 글자 → 주제 순으로 찾는다 */
export function artOf(item: Pick<ShareItem, 'slug' | 'emoji' | 'category'>): ArtKind {
  return (
    BY_SLUG[item.slug] ??
    BY_EMOJI.find(([e]) => item.emoji.startsWith(e))?.[1] ??
    BY_CATEGORY[item.category] ??
    'star'
  )
}

/**
 * 표지 바탕 — 결영: "주황색 배경 말고 핑크나 네이비" (2026-11-30). 자료마다 둘 중 하나로 고정.
 * 2026-12-01 결영: "점박이 없애줘, 귀여운 느낌보다 고급스러운 느낌으로" — 점무늬를 빼고
 * 핑크는 따뜻한 아이보리, 네이비는 더 깊은 남색으로. (이름 pink는 그대로 둔다 — 자료마다 고정된 색 짝)
 */
const PINK = '#F3EEE6'
const NAVY = '#1C2A47'
const IVORY_TEXT = '#F5EFE4'
export function coverTone(slug: string): 'pink' | 'navy' {
  let h = 0
  for (const ch of slug) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return h % 2 ? 'navy' : 'pink'
}

/**
 * 자료 표지 — 핑크·네이비 바탕 + 작은 물방울 무늬 + 가운데 그림. NEW·공유 버튼은 children으로 얹는다.
 * art: 표지 크기에 맞춘 그림 크기 (예: 'w-[46%]')
 */
export function ShareCover({
  item,
  className = '',
  art = 'w-[42%]',
  small = false,
  children,
}: {
  item: Pick<ShareItem, 'slug' | 'emoji' | 'category' | 'tint' | 'cover' | 'coverText'>
  className?: string
  art?: string
  /** 목록처럼 작은 자리 — 폭 320 그림을 쓴다 */
  small?: boolean
  children?: ReactNode
}) {
  const navy = coverTone(item.slug) === 'navy'
  // 작은 그림이 아직 없으면 큰 그림으로 한 번 더
  const [noSmall, setNoSmall] = useState(false)
  const useSmall = small && !noSmall
  const thumb = useSmall ? smallThumbOf(item.slug) : thumbOf(item.slug)
  // 그림이 아직 없으면(새 칼럼을 막 올린 때) 예전 표지로
  const [broken, setBroken] = useState(false)
  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden ${className}`}
      style={{
        backgroundColor: navy ? NAVY : PINK,
        // 안쪽 가는 테두리 한 줄 — 무늬 대신 정돈된 느낌
        boxShadow: `inset 0 0 0 1px ${navy ? 'rgba(245,239,228,0.14)' : 'rgba(28,42,71,0.08)'}`,
        // 글자 표지는 표지 너비에 맞춰 글씨 크기를 잡는다 (cqw)
        containerType: 'inline-size',
      }}
    >
      {thumb && !broken ? (
        // 사진 썸네일 — 사진 위에 제목이 그려진 그림 (2026-12-08)
        <img
          src={thumb}
          alt=""
          loading="lazy"
          onError={() => (useSmall ? setNoSmall(true) : setBroken(true))}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : item.coverText ? (
        // 카페 칼럼 표지의 큰 글씨만 (2026-12-01 결영: "분위기가 안 맞아, 썸네일 글자만 큰글씨만")
        <p
          className="break-keep px-[9%] text-center font-bold leading-[1.3] tracking-[-0.02em]"
          style={{ fontSize: '8cqw', color: navy ? IVORY_TEXT : NAVY }}
        >
          {item.coverText.map((l, i) => (
            <span key={i} className="block">
              {l}
            </span>
          ))}
        </p>
      ) : item.cover ? (
        // 카페 표지 사진 — 글자가 든 카드라 잘리지 않게 통째로. 네이버 사진은 주소를 안 보내야 열린다
        <img
          src={item.cover}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          className="h-full w-full object-contain"
        />
      ) : (
        <CuteArt kind={artOf(item)} className={`aspect-square max-w-[220px] ${art}`} />
      )}
      {children}
    </div>
  )
}
