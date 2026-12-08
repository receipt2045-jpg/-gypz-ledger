import { describe, expect, it } from "vitest";
import {
  confessEntries,
  confessSums,
  hintKey,
  missingConfessedItems,
  monthSpend,
  monthConfessions,
  ymOfIso,
} from "./confessLedger";
import type { BudgetItem, Confession } from "../types";

const c = (
  id: string,
  memberNo: 1 | 2,
  kind: Confession["kind"],
  category: string,
  amount: number,
  createdAt: string,
): Confession => ({ id, memberNo, kind, category, amount, createdAt });

// 로컬 시간 기준 ISO 문자열 (테스트가 실행 환경 타임존에 흔들리지 않게)
const localIso = (y: number, m: number, d: number, h = 12) =>
  new Date(y, m - 1, d, h).toISOString();

const item = (
  member: 1 | 2,
  group: BudgetItem["group"],
  category: string,
): BudgetItem => ({
  id: `${member}-${group}-${category}`,
  group,
  category,
  member,
  planned: 0,
  actual: 0,
});

describe("ymOfIso — 로컬 시간 기준 월", () => {
  it("로컬 날짜의 달을 돌려준다", () => {
    expect(ymOfIso(localIso(2026, 8, 15))).toBe("2026-08");
  });
  it("월말 자정 직전도 그 달로 유지된다", () => {
    expect(ymOfIso(localIso(2026, 8, 31, 23))).toBe("2026-08");
  });
  it("월초 자정 직후도 그 달로 유지된다", () => {
    expect(ymOfIso(localIso(2026, 9, 1, 0))).toBe("2026-09");
  });
});

describe("monthConfessions", () => {
  const list = [
    c("1", 1, "variable", "식비", 9000, localIso(2026, 8, 1)),
    c("2", 2, "variable", "카페", 5500, localIso(2026, 8, 20)),
    c("3", 1, "variable", "식비", 3000, localIso(2026, 7, 30)),
  ];
  it("해당 월만 걸러낸다", () => {
    expect(monthConfessions(list, "2026-08").map((x) => x.id)).toEqual([
      "1",
      "2",
    ]);
  });
  it("없는 달은 빈 배열", () => {
    expect(monthConfessions(list, "2026-12")).toEqual([]);
  });
});

describe("confessSums — 구성원·그룹·카테고리별 합계", () => {
  const list = [
    c("1", 1, "variable", "식비", 9000, localIso(2026, 8, 1)),
    c("2", 1, "variable", "식비", 6000, localIso(2026, 8, 2)),
    c("3", 2, "variable", "식비", 4000, localIso(2026, 8, 3)),
    c("4", 1, "fixed", "구독", 17000, localIso(2026, 8, 4)),
    c("5", 1, "variable", "식비", 1000, localIso(2026, 7, 9)), // 다른 달
  ];
  it("같은 사람·같은 카테고리는 합산", () => {
    expect(confessSums(list, "2026-08").get("1:variable:식비")).toBe(15000);
  });
  it("사람이 다르면 따로 집계", () => {
    expect(confessSums(list, "2026-08").get("2:variable:식비")).toBe(4000);
  });
  it("그룹이 다르면 따로 집계", () => {
    expect(confessSums(list, "2026-08").get("1:fixed:구독")).toBe(17000);
  });
  it("다른 달은 섞이지 않는다", () => {
    expect(confessSums(list, "2026-08").get("1:variable:식비")).not.toBe(16000);
  });

  it("무지출(0원)은 정산 합계에 잡히지 않는다", () => {
    const withNoSpend = [
      ...list,
      c("n1", 1, "variable", "무지출", 0, localIso(2026, 8, 5)),
    ];
    const sums = confessSums(withNoSpend, "2026-08");
    expect(sums.has("1:variable:무지출")).toBe(false);
    expect(sums.get("1:variable:식비")).toBe(15000); // 나머지는 그대로
  });
});

describe("confessEntries — 합계 밑에 펼쳐 볼 내역", () => {
  const list = [
    c("1", 1, "variable", "식비", 9000, localIso(2026, 8, 1)),
    c("2", 1, "variable", "식비", 6000, localIso(2026, 8, 3)),
    c("3", 2, "variable", "식비", 4000, localIso(2026, 8, 2)),
    c("4", 1, "variable", "식비", 1000, localIso(2026, 7, 9)), // 다른 달
  ];

  it("합계와 같은 키로 묶인다", () => {
    expect(
      confessEntries(list, "2026-08")
        .get("1:variable:식비")
        ?.map((e) => e.id),
    ).toEqual(["2", "1"]);
  });

  it("최근 것이 위에 온다", () => {
    const got = confessEntries(list, "2026-08").get("1:variable:식비")!;
    expect(got[0].id).toBe("2"); // 8/3
    expect(got[1].id).toBe("1"); // 8/1
  });

  it("사람이 다르면 섞이지 않는다", () => {
    expect(
      confessEntries(list, "2026-08")
        .get("2:variable:식비")
        ?.map((e) => e.id),
    ).toEqual(["3"]);
  });

  it("다른 달은 들어오지 않는다", () => {
    expect(confessEntries(list, "2026-08").get("1:variable:식비")).toHaveLength(
      2,
    );
  });

  it("내역 합이 합계와 정확히 같다 — 어긋나면 사용자가 앱을 못 믿는다", () => {
    const withNoSpend = [
      ...list,
      c("n1", 1, "variable", "무지출", 0, localIso(2026, 8, 5)),
    ];
    const sums = confessSums(withNoSpend, "2026-08");
    const logs = confessEntries(withNoSpend, "2026-08");
    for (const [key, total] of sums) {
      const listed = (logs.get(key) ?? []).reduce((a, e) => a + e.amount, 0);
      expect(listed).toBe(total);
    }
    expect(logs.has("1:variable:무지출")).toBe(false);
  });
});

describe("missingConfessedItems — 정산에 빠진 고백 항목", () => {
  const sums = new Map([
    ["1:variable:식비", 150000],
    ["1:variable:카페", 42000],
    ["1:fixed:구독", 17000],
    ["2:variable:식비", 30000],
  ]);

  it("목록에 없는 항목만, 금액 큰 순으로 돌려준다", () => {
    const got = missingConfessedItems(sums, 1, ["variable"], []);
    expect(got).toEqual([
      { group: "variable", category: "식비", amount: 150000, member: 1 },
      { group: "variable", category: "카페", amount: 42000, member: 1 },
    ]);
  });

  it("이미 정산 목록에 있으면 제외한다", () => {
    const got = missingConfessedItems(
      sums,
      1,
      ["variable"],
      [item(1, "variable", "식비")],
    );
    expect(got.map((g) => g.category)).toEqual(["카페"]);
  });

  it("다른 구성원의 고백은 넘어오지 않는다", () => {
    const got = missingConfessedItems(sums, 2, ["variable"], []);
    expect(got).toEqual([
      { group: "variable", category: "식비", amount: 30000, member: 2 },
    ]);
  });

  it("현재 스텝의 그룹만 본다", () => {
    const got = missingConfessedItems(sums, 1, ["fixed"], []);
    expect(got).toEqual([
      { group: "fixed", category: "구독", amount: 17000, member: 1 },
    ]);
  });

  it("배우자가 같은 카테고리를 가지고 있어도 내 것은 여전히 빠진 항목", () => {
    const got = missingConfessedItems(
      sums,
      1,
      ["variable"],
      [item(2, "variable", "식비")],
    );
    expect(got.map((g) => g.category)).toEqual(["식비", "카페"]);
  });

  it("예산 모드(합계 없음)에선 빈 배열", () => {
    expect(missingConfessedItems(null, 1, ["variable"], [])).toEqual([]);
  });

  it("카테고리명에 ':'가 있어도 온전히 복원한다", () => {
    const odd = new Map([["1:variable:커피:테이크아웃", 5000]]);
    expect(missingConfessedItems(odd, 1, ["variable"], [])).toEqual([
      {
        group: "variable",
        category: "커피:테이크아웃",
        amount: 5000,
        member: 1,
      },
    ]);
  });
});

describe("monthSpend — 이번 달 쓴 돈 · 남은 생활비·용돈", () => {
  const at = localIso(2026, 8, 10);
  const conf: Confession[] = [
    c("a", 1, "variable", "식비", 30_000, at),
    c("b", 1, "fixed", "통신", 50_000, at),
    c("d", 1, "income", "부수입", 100_000, at),
    c("e", 1, "variable", "무지출", 0, at),
    { ...c("f", 1, "variable", "식비", 40_000, at), shared: true },
    c("g", 2, "variable", "카페", 5_000, at),
    c("h", 1, "variable", "식비", 9_000, localIso(2026, 7, 31)),
  ];
  const items = [
    { ...item(1, "variable", "식비"), planned: 200_000 },
    { ...item(1, "fixed", "용돈"), planned: 300_000 },
    { ...item(1, "fixed", "통신"), planned: 50_000 },
    { ...item(1, "variable", "장보기"), planned: 600_000, shared: true },
  ];

  it("사람별: 공동·수입·무지출·다른 달은 빼고, 예산은 생활비+용돈만", () => {
    expect(monthSpend(conf, items, "2026-08", 1)).toEqual({
      spent: 80_000,
      count: 2,
      budget: 500_000,
      budgetSpent: 30_000,
    });
  });

  it("공동: 공동 기록과 공동 칸 예산만", () => {
    expect(monthSpend(conf, items, "2026-08", "shared")).toEqual({
      spent: 40_000,
      count: 1,
      budget: 600_000,
      budgetSpent: 40_000,
    });
  });

  it("'용돈'으로 적은 기록은 남은 용돈에서 빠진다", () => {
    const r = monthSpend(
      [c("y", 2, "fixed", "용돈", 20_000, at)],
      [],
      "2026-08",
      2,
    );
    expect(r.budgetSpent).toBe(20_000);
  });
});

describe("공동 변동지출 — 정산에서 공동 칸으로 따로 (결영 12-08)", () => {
  const at = localIso(2026, 8, 10);
  const list: Confession[] = [
    c("a", 1, "variable", "식비", 30_000, at),
    { ...c("b", 1, "variable", "식비", 50_000, at), shared: true },
    { ...c("d", 2, "variable", "외식", 20_000, at), shared: true },
  ];

  it("기본(가계부·연간 탭)은 적은 사람 합계에 그대로 섞는다", () => {
    expect(confessSums(list, "2026-08").get("1:variable:식비")).toBe(80_000);
  });

  it("splitShared면 공동 기록을 따로 센다", () => {
    const sums = confessSums(list, "2026-08", { splitShared: true });
    expect(sums.get("1:variable:식비")).toBe(30_000);
    expect(sums.get(hintKey(1, "variable", "식비", true))).toBe(50_000);
    expect(sums.get(hintKey(2, "variable", "외식", true))).toBe(20_000);
    const logs = confessEntries(list, "2026-08", { splitShared: true });
    expect(
      logs.get(hintKey(1, "variable", "식비", true))!.map((x) => x.id),
    ).toEqual(["b"]);
  });

  it("정산 목록에 공동 칸이 없으면 빠진 항목으로 공동 표시와 함께 나온다", () => {
    const sums = confessSums(list, "2026-08", { splitShared: true });
    const got = missingConfessedItems(
      sums,
      1,
      ["variable"],
      [item(1, "variable", "식비")],
    );
    expect(got).toEqual([
      {
        group: "variable",
        category: "식비",
        amount: 50_000,
        member: 1,
        shared: true,
      },
    ]);
    const withShared = [
      item(1, "variable", "식비"),
      { ...item(1, "variable", "식비"), id: "s", shared: true },
    ];
    expect(missingConfessedItems(sums, 1, ["variable"], withShared)).toEqual(
      [],
    );
  });

  it("공동 칸만 있고 개인 칸이 없으면 개인 기록이 빠진 항목", () => {
    const sums = confessSums(list, "2026-08", { splitShared: true });
    const onlyShared = [{ ...item(1, "variable", "식비"), shared: true }];
    expect(missingConfessedItems(sums, 1, ["variable"], onlyShared)).toEqual([
      { group: "variable", category: "식비", amount: 30_000, member: 1 },
    ]);
  });
});
