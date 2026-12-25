import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import Stocks from "./Stocks";
import StockJournal from "./StockJournal";
import { seedStore } from "../test/renderScreen";

function open(path: string) {
  seedStore({ memberNo: 1 }); // householdId 없음 → 예시 일지(메모리)
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/stocks" element={<Stocks />} />
        <Route path="/stocks/:id" element={<StockJournal />} />
      </Routes>
    </MemoryRouter>,
  );
  return { user };
}

describe("주식 일지 (2026-10-25)", () => {
  it("목록: 종목별 평가금액·수익률·목표가까지", async () => {
    open("/stocks");
    expect(await screen.findByText("SK하이닉스")).toBeInTheDocument();
    expect(screen.getByText("2,500,000원")).toBeInTheDocument();
    expect(screen.getByText("+25.0%")).toBeInTheDocument();
    for (const word of [
      "평가손익",
      "현재가",
      "평균단가",
      "보유수량",
      "매입금액",
    ])
      expect(screen.getAllByText(word).length).toBeGreaterThan(0);
    expect(screen.getByText("+500,000원")).toBeInTheDocument();
    // 2026-11-25 엑셀 표 — 목표가 칸
    expect(screen.getByText(/300,000원 · 20% 남음/)).toBeInTheDocument();
  });

  it("종목 일지: 오늘 매수 → 평균단가가 바뀌고 기록이 쌓인다, 배우자 한 줄", async () => {
    const { user } = open("/stocks/sample-hynix");
    expect(await screen.findByText("종목 선정 사유")).toBeInTheDocument();
    expect(screen.getByText("10주")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "+ 오늘 기록하기" }));
    await user.type(screen.getByLabelText("수량"), "10");
    await user.clear(screen.getByLabelText("단가"));
    await user.type(screen.getByLabelText("단가"), "220000");
    expect(
      screen.getByText(/매수 후 보유수량 20주, 평균단가 210,000원/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "더 싸져서" }));
    await user.click(screen.getByRole("button", { name: /불안/ }));
    await user.click(screen.getByRole("button", { name: "일지에 남기기" }));
    expect(await screen.findByText("20주")).toBeInTheDocument();
    expect(screen.getByText("10주 매수")).toBeInTheDocument();

    await user.click(
      screen.getAllByRole("button", { name: "한 줄 남기기" })[0],
    );
    await user.click(screen.getByRole("button", { name: "목표 지키기" }));
    expect(await screen.findByText("목표 지키기")).toBeInTheDocument();
  });

  it("보유수량보다 많이 매도할 수 없다", async () => {
    const { user } = open("/stocks/sample-hynix");
    await user.click(
      await screen.findByRole("button", { name: "+ 오늘 기록하기" }),
    );
    await user.click(screen.getByRole("button", { name: "매도" }));
    await user.type(screen.getByLabelText("수량"), "11");
    await user.click(screen.getByRole("button", { name: "일지에 남기기" }));
    expect(screen.getByText(/보유수량이 10주예요/)).toBeInTheDocument();
  });
});
