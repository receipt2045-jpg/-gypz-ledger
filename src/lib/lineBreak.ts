// ── 칼럼 줄바꿈 다듬기 (2026-12-31 결영: "다른 칼럼 본문 줄바꿈도 검토해줘") ──
// 원고 글자는 그대로 두고, 화면에 그릴 때만 눈에 안 보이는 글자를 넣어 어색한 자리에서 안 끊기게 한다.
// CSS(text-wrap: pretty)는 예전 아이폰에서 안 먹어서 글자로 처리한다.

/** 붙임표 — 폭이 없고, 양옆에서 줄이 안 바뀐다 */
const WJ = '\u2060'
/** 줄이 안 바뀌는 빈칸 */
const NBSP = '\u00a0'

/** 이만큼(빈칸 빼고)도 안 되는 글자가 마지막 줄에 혼자 남지 않게 앞말과 묶는다 */
const TAIL = 5
/** 묶은 덩어리가 이보다 길어지면 좁은 폰에서 칸을 넘칠 수 있어 묶지 않는다 */
const MAX = 14

/** 띄어 쓰지 않은 자리에서 끊기지 않게: "5.3% / 까지" · "82 / ㎡" · "90조 / ~110조" · "‘중립’ / 으로" */
export function glue(t: string): string {
  return (
    t
      // 기호 뒤에 바로 붙은 말
      .replace(/([%㎡)”’」』○])(?=[가-힣\d○])/g, `$1${WJ}`)
      // 굵은 글씨가 %에서 끝나고 바로 조사가 이어질 때 ("**5%**로")
      .replace(/([%㎡)”’])$/, `$1${WJ}`)
      // 앞말에 바로 붙은 기호·웃음 (가운뎃점은 뒤에서만 끊긴다)
      .replace(/(\S)(?=[㎡~+·｜])/g, `$1${WJ}`)
      .replace(/~(?=\S)/g, `~${WJ}`)
      .replace(/([.?!])(?=[ㅎㅋㅠㅜ]|\p{Extended_Pictographic})/gu, `$1${WJ}`)
      .replace(/(\.\.\.|\?)(?=[가-힣])/g, `$1${WJ}`)
      // <악재>, S-3, 000-0000
      .replace(/<(?=[가-힣])/g, `<${WJ}`)
      .replace(/([가-힣])(?=>)/g, `$1${WJ}`)
      .replace(/([A-Z\d]-)(?=[A-Z\d])/g, `$1${WJ}`)
  )
}

const UNIT = /(\d[십백천만억조]*) (?=(?:원|달러|가구|명|건|㎡))/g

/** 표 칸 — 칸이 좁아서 숫자와 단위만 묶는다. 원고에 있는 줄바꿈은 그대로 */
export const cell = (t: string) => glue(t.replace(UNIT, `$1${NBSP}`))

/**
 * 문단 조각들에서 빈칸을 묶는다 — 글자 수가 그대로라 빨간펜·형광펜 자리가 안 밀린다.
 * - "100만 원"처럼 숫자와 단위
 * - 문단 맨 끝의 짧은 말("봅니다.")은 앞말과 같이 내려가게
 */
export function tie(segs: string[]): string[] {
  const all = segs.join('')
  const c = all.split('')
  const bind = (from: number, to: number) => {
    // 빈칸이 여러 개면 하나만 남긴다 (화면에서도 원래 한 칸으로 보인다)
    for (let i = from; i < to; i++) c[i] = i === from ? NBSP : WJ
  }
  for (const m of all.matchAll(UNIT)) bind(m.index + m[1].length, m.index + m[0].length)
  let i = all.trimEnd().length
  let n = 0
  while (i > 0) {
    if (/\s/.test(all[i - 1])) {
      if (n > TAIL) break
      let from = i - 1
      while (from > 0 && /\s/.test(all[from - 1])) from--
      if (from === 0) break
      const word = all.slice(0, from).match(/\S+$/)![0].length
      if (n + word > MAX) break
      bind(from, i)
      i = from
    } else {
      n++
      i--
    }
  }
  let at = 0
  return segs.map((s) => c.slice(at, (at += s.length)).join(''))
}

/** 굵은 글씨 없는 한 줄 — 제목·상자·사진 설명 */
export const neat = (t: string) => glue(tie([t])[0])
