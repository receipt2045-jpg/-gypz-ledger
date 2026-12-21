// 칼럼이 moabuli.com에 뜨면 제목·링크를 텔레그램 부부방(오늘의 경제)에 보낸다 — Supabase Edge Function (2026-12-21)
//
// GitHub column-publish의 scripts/columns/confirm-live.cjs가 사이트에 뜬 걸 확인하고 노션을 '올라감'으로 바꾼 직후
// { id }만 보낸다. 제목은 이 함수가 moabuli.com/columns/index.json에서 직접 읽는다 — 아무나 불러도 가짜 글을 못 보낸다.
// 같은 번호는 한 번만 보낸다(column_notices 표), 사흘 넘은 칼럼은 보내지 않는다 — 함수를 반복해 불러 방을 도배하는 걸 막는다.
//
// 받는 방: TELEGRAM_ALLOWED_CHAT_ID (오늘의 경제 부부방)
// 설정(Secrets): TELEGRAM_BOT_TOKEN, TELEGRAM_ALLOWED_CHAT_ID (둘 다 이미 있음)
// 표: supabase/column-notices.sql
import { createClient } from "npm:@supabase/supabase-js";

const BOT = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
const CHAT = (Deno.env.get("TELEGRAM_ALLOWED_CHAT_ID") ?? "").trim();
const SITE = "https://moabuli.com";
const MAX_AGE_DAYS = 3;

const ok = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

interface ColumnMeta {
  id: number;
  title: string;
  date: string; // YYYY-MM-DD (한국 날짜)
  writer?: string;
}

/** 오늘 한국 날짜와 며칠 차이인지 */
function daysAgo(date: string): number {
  const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
  return (Date.parse(today) - Date.parse(date)) / 86_400_000;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return ok({ error: "POST only" }, 405);
  try {
    const { id } = await req.json().catch(() => ({}));
    if (!/^\d{4,7}$/.test(String(id ?? ""))) return ok({ error: "bad id" }, 400);
    if (!BOT || !CHAT) return ok({ sent: false, why: "no telegram secrets" });

    // 사이트에 진짜 있는 칼럼인지 — 목록과 본문 둘 다 확인
    const list: ColumnMeta[] = await fetch(`${SITE}/columns/index.json?nc=${Date.now()}`).then((r) =>
      r.ok ? r.json() : [],
    );
    const meta = list.find((c) => String(c.id) === String(id));
    if (!meta) return ok({ sent: false, why: "not on site" });
    const body = await fetch(`${SITE}/columns/${id}.json?nc=${Date.now()}`);
    if (!body.ok) return ok({ sent: false, why: "body missing" });
    if (daysAgo(meta.date) > MAX_AGE_DAYS) return ok({ sent: false, why: "too old" });

    // 같은 번호는 한 번만 — 먼저 표에 넣고, 이미 있으면 그만
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { error: dup } = await db.from("column_notices").insert({ id: Number(id) });
    if (dup) return ok({ sent: false, why: dup.code === "23505" ? "already sent" : dup.message });

    const text = `📮 새 칼럼이 올라왔어요\n\n${meta.title}${meta.writer ? ` (${meta.writer})` : ""}\n${SITE}/column/${id}`;
    const res = await fetch(`https://api.telegram.org/bot${BOT}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: CHAT, text }),
    });
    if (!res.ok) {
      console.error("[column-notify] telegram", res.status, await res.text());
      // 못 보냈으면 표에서 빼서 다음에 다시 보낼 수 있게
      await db.from("column_notices").delete().eq("id", Number(id));
      return ok({ sent: false, why: "telegram failed" });
    }
    return ok({ sent: true });
  } catch (err) {
    console.error("[column-notify]", err);
    return ok({ sent: false, why: "error" }, 500);
  }
});
