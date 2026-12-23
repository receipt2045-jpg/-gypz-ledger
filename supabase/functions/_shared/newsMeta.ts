// 기사 사진·언론사 받기 — telegram-post가 쓴다 (2026-10-06, 다시 시도·지난 기사 채우기 2026-12-23)
// 한 번 못 열면 그 기사는 끝까지 빈칸이던 것(12/15·16은 여섯 개 모두) → 세 번까지 다시 열고,
// 그래도 못 연 기사는 다음 뉴스가 올라올 때 최근 글에서 찾아 채운다.

export interface NewsMetaRow {
  url: string;
  image: string | null;
  press: string | null;
}

const URL_RE = /https?:\/\/[^\s<>"')\]]+/g;
const decode = (s: string) =>
  s.replace(/&#x3D;/g, "=").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

/** 글들 속 기사 주소 — 앞 글부터, 겹치는 건 한 번만 */
export function newsUrls(bodies: string[]): string[] {
  return [...new Set(bodies.flatMap((b) => b.match(URL_RE) ?? []))];
}

export function parseNewsMeta(url: string, html: string): NewsMetaRow | null {
  const pick = (re: RegExp) => {
    const m = html.match(re);
    return m ? decode(m[1]) : null;
  };
  let image = pick(/<meta property="og:image" content="([^"]+)"/);
  // 사진 없는 기사는 네이버 기본 그림이 온다 — 앱에서 빈칸으로 그리게 비워 둔다
  if (image?.includes("static.news/image/news/ogtag")) image = null;
  const press = pick(/<meta name="twitter:creator" content="([^"]+)"/);
  // 둘 다 없으면 기사 화면이 아니다(막힌 화면 등) — 저장하면 다시 안 찾으니 실패로 친다
  return image || press ? { url, image, press } : null;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** 기사 하나 — 못 열면 조금 쉬고 다시, 모두 tries번 */
export async function fetchNewsMeta(
  url: string,
  { tries = 3, waitMs = 1000, get = fetch as typeof fetch } = {},
): Promise<NewsMetaRow | null> {
  for (let i = 0; i < tries; i++) {
    if (i) await sleep(waitMs * i);
    try {
      const res = await get(url, {
        headers: { "user-agent": "Mozilla/5.0 (compatible; moabuli-news/1.0)" },
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const row = parseNewsMeta(url, await res.text());
        if (row) return row;
      } else {
        await res.body?.cancel();
      }
      console.warn(`기사 정보 못 받음 ${res.status} (${i + 1}/${tries}) ${url}`);
    } catch (err) {
      console.warn(`기사 정보 못 받음 (${i + 1}/${tries}) ${url}`, err);
    }
  }
  return null;
}

/** 여러 기사 — 한꺼번에 몰리지 않게 size개씩 */
export async function fetchNewsMetaAll(
  urls: string[],
  opts: Parameters<typeof fetchNewsMeta>[1] = {},
  size = 3,
): Promise<NewsMetaRow[]> {
  const out: NewsMetaRow[] = [];
  for (let i = 0; i < urls.length; i += size) {
    const rows = await Promise.all(urls.slice(i, i + size).map((u) => fetchNewsMeta(u, opts)));
    out.push(...rows.filter((r): r is NewsMetaRow => r !== null));
  }
  return out;
}
