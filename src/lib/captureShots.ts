// 캡처 여러 장 한 번에 (2026-12-25 결영: "사진은 5개까지 올릴 수 있게") — 소비 캡처·주식 캡처가 같이 쓴다

/** 한 번에 고를 수 있는 사진 수 */
export const MAX_SHOTS = 5;

/**
 * 앞에서부터 5장까지 동시에 읽는다. 몇 장이 실패해도 읽힌 건 살린다.
 * 한 장도 못 읽었으면 첫 번째 오류를 그대로 던진다.
 */
export async function readShots<T>(
  files: File[],
  read: (f: File) => Promise<T>,
): Promise<{ results: T[]; notes: string[] }> {
  const picked = files.slice(0, MAX_SHOTS);
  const settled = await Promise.allSettled(picked.map(read));
  const results = settled.flatMap((s) =>
    s.status === "fulfilled" ? [s.value] : [],
  );
  const failed = settled.find((s) => s.status === "rejected");
  if (failed && results.length === 0) throw failed.reason;
  const notes: string[] = [];
  const missed = picked.length - results.length;
  if (missed > 0)
    notes.push(`${missed}장은 읽지 못했어요. 그 사진만 다시 올려 주세요`);
  if (files.length > MAX_SHOTS)
    notes.push(
      `한 번에 ${MAX_SHOTS}장까지라 ${files.length - MAX_SHOTS}장은 빼고 읽었어요`,
    );
  return { results, notes };
}

/**
 * 스크롤하며 찍은 캡처는 위아래가 겹친다 — 다른 사진에 또 나온 같은 건은 한 번만 남긴다.
 * 한 사진 안에 같은 건이 두 번 있으면 진짜 두 건이라 둘 다 둔다.
 * 겹친 것 가운데 또렷하게 읽힌 쪽을 쓴다.
 */
export function mergeShots<T extends { confident?: boolean }>(
  shots: T[][],
  keyOf: (it: T) => string,
): { items: T[]; overlap: T[] } {
  const items: T[] = [];
  const overlap: T[] = [];
  const at = new Map<string, number[]>();
  for (const shot of shots) {
    const seen = new Map<string, number>();
    for (const it of shot) {
      const key = keyOf(it);
      const nth = seen.get(key) ?? 0;
      seen.set(key, nth + 1);
      const places = at.get(key) ?? [];
      if (nth < places.length) {
        overlap.push(it);
        if (items[places[nth]].confident === false && it.confident !== false)
          items[places[nth]] = it;
      } else {
        at.set(key, [...places, items.length]);
        items.push(it);
      }
    }
  }
  return { items, overlap };
}
