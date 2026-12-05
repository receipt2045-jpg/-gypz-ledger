/**
 * 식단 달력을 우리집 기준대로 (2026-12-06 결영: "12월 식단 달력에 우리집 집밥 기준대로 바꾸는 기능").
 * 원고는 2.5인분(어른 2 + 아기 1) 기준 — 우리집 인분 ÷ 2.5 배로 재료 양·장보기 값을 바꾸고,
 * 못 먹는 재료가 든 품목·끼니를 찾는다. 메뉴는 원고 그대로 둔다.
 */

const FRACTIONS: [number, string][] = [
  [1 / 4, '1/4'],
  [1 / 3, '1/3'],
  [1 / 2, '1/2'],
  [2 / 3, '2/3'],
  [3 / 4, '3/4'],
  [1, '1'],
]

const trim = (v: number) => String(Math.round(v * 10) / 10)

function scaleOne(n: number, unit: string, f: number): string {
  const v = n * f
  if (/^(g|ml)$/i.test(unit))
    return String(Math.max(5, Math.round(v / (v >= 100 ? 10 : 5)) * (v >= 100 ? 10 : 5)))
  if (/^(kg|l)$/i.test(unit)) return trim(Math.max(0.1, v))
  // 개·모·단·봉·통·큰술… — 1보다 작으면 흔한 분수, 크면 0.5 단위
  if (v < 1) {
    let best = FRACTIONS[0]
    for (const fr of FRACTIONS) if (Math.abs(fr[0] - v) < Math.abs(best[0] - v)) best = fr
    return best[1]
  }
  return trim(Math.round(v * 2) / 2)
}

/** "350g" ×1.6 → "560g", "1/4통" ×2 → "1/2통", "2토막(300g)" ×1.5 → "3토막(450g)" */
export function scaleQty(text: string, f: number): string {
  if (Math.abs(f - 1) < 1e-9) return text
  return text.replace(
    /(\d+(?:\.\d+)?)(?:\/(\d+))?(\s*)(kg|ml|g|L|l)?/g,
    (_m, a, b, sp, unit = '') => {
      const n = b ? Number(a) / Number(b) : Number(a)
      return `${scaleOne(n, unit, f)}${sp}${unit}`
    },
  )
}

/** 값은 백 원 단위로 */
export const scalePrice = (price: number, f: number) => Math.round((price * f) / 100) * 100

/** 원고 기준 인분 — 어른 2 + 아기(만 2세) 1 */
export const BASE_PORTIONS = 2.5

// 같은 재료를 다르게 부르는 말
const ALIAS: Record<string, string[]> = {
  달걀: ['계란'],
  계란: ['달걀'],
  고추: ['고춧가루', '청양'],
  버섯: ['표고', '느타리', '팽이', '새송이'],
  우유: ['치즈', '버터'],
}

/** 글에 들어 있는 못 먹는 재료 — ['새우'] */
export function excludedIn(text: string, exclude: string[]): string[] {
  return exclude.filter((w) => [w, ...(ALIAS[w] ?? [])].some((x) => x && text.includes(x)))
}
