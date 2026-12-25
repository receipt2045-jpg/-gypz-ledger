import { describe, expect, it } from "vitest";
import { mergeShots, readShots } from "./captureShots";

const files = (n: number) =>
  Array.from({ length: n }, (_, i) => new File(["x"], `${i}.png`));
type Shot = { k: string; confident?: boolean };
const key = (it: Shot) => it.k;

describe("캡처 여러 장", () => {
  it("다섯 장까지만 읽고, 넘은 장수를 알린다", async () => {
    const r = await readShots(files(7), async (f) => f.name);
    expect(r.results).toEqual(["0.png", "1.png", "2.png", "3.png", "4.png"]);
    expect(r.notes).toEqual(["한 번에 5장까지라 2장은 빼고 읽었어요"]);
  });
  it("한 장이 실패해도 나머지는 살리고, 모두 실패하면 오류를 던진다", async () => {
    const r = await readShots(files(3), async (f) => {
      if (f.name === "1.png") throw new Error("no");
      return f.name;
    });
    expect(r.results).toEqual(["0.png", "2.png"]);
    expect(r.notes[0]).toContain("1장은 읽지 못했어요");
    await expect(
      readShots(files(2), () => Promise.reject(new Error("no"))),
    ).rejects.toThrow("no");
  });
  it("사진끼리 겹친 건은 한 번만, 한 사진 안의 같은 두 건은 둘 다", () => {
    const a: Shot = { k: "a" };
    const r = mergeShots<Shot>(
      [
        [a, a, { k: "b" }],
        [{ k: "b" }, { k: "c" }],
      ],
      key,
    );
    expect(r.items.map(key)).toEqual(["a", "a", "b", "c"]);
    expect(r.overlap.map(key)).toEqual(["b"]);
  });
  it("겹치면 또렷하게 읽힌 쪽을 쓴다", () => {
    const r = mergeShots(
      [[{ k: "a", confident: false }], [{ k: "a", confident: true }]],
      key,
    );
    expect(r.items).toEqual([{ k: "a", confident: true }]);
  });
});
