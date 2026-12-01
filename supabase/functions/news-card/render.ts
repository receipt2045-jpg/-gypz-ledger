// 오늘의 경제 글 → PNG (satori로 그림 요소를 SVG로, resvg로 PNG로). index.ts와 로컬 시험이 같이 쓴다.
import satori from "npm:satori@0.12.2";
import { initWasm, Resvg } from "npm:@resvg/resvg-wasm@2.6.2";
import { cardData, ogCard, storyCard, type CardPost } from "../_shared/newsCard.ts";

const FONT = "https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/public/static/";
const WASM = "https://cdn.jsdelivr.net/npm/@resvg/resvg-wasm@2.6.2/index_bg.wasm";

type Font = { name: string; data: ArrayBuffer; weight: 600 | 700 | 800; style: "normal" };
let ready: Promise<Font[]> | null = null;

/** 글꼴·그림 엔진은 한 번만 받는다 (함수가 깨어 있는 동안 재사용) */
function setup(): Promise<Font[]> {
  ready ??= (async () => {
    await initWasm(fetch(WASM));
    const get = async (file: string, weight: Font["weight"]): Promise<Font> => {
      const res = await fetch(FONT + file);
      if (!res.ok) throw new Error(`글꼴을 못 받았어요: ${file}`);
      return { name: "Pretendard", data: await res.arrayBuffer(), weight, style: "normal" };
    };
    return Promise.all([
      get("Pretendard-SemiBold.otf", 600),
      get("Pretendard-Bold.otf", 700),
      get("Pretendard-ExtraBold.otf", 800),
    ]);
  })().catch((e) => {
    ready = null;
    throw e;
  });
  return ready;
}

export type CardSize = "story" | "og";

export async function renderCard(post: CardPost, size: CardSize): Promise<Uint8Array> {
  const fonts = await setup();
  const d = cardData(post);
  const [el, width, height] = size === "og" ? [ogCard(d), 1200, 630] : [storyCard(d), 1080, 1350];
  // deno-lint-ignore no-explicit-any
  const svg = await satori(el as any, { width, height, fonts });
  return new Resvg(svg).render().asPng();
}
