// 텔레그램 → 모아불리 '오늘의 경제' — Supabase Edge Function (2026-10-05, 2026-10-06 중계 자동 올리기)
//
// 두 군데서 글이 들어온다.
//   ① 중계(구글 Apps Script '텔레그램 중계')가 [텔레그램] 메일을 부부방에 넘길 때 같이 보낸다
//      → 아침 7시 30분 루틴 글이 검토 전에 먼저 앱에 올라가 있다. (본문 { relay: true, text })
//   ② 부부방에서 뉴스 메시지에 "올려"라고 답장하거나, 고친 글을 통째로 보낸다 (텔레그램 webhook)
// 같은 날짜·같은 제목 글이 이미 있으면 새로 만들지 않고 고친 글로 바꾼다.
//
// 막는 것: 텔레그램·중계 둘 다 비밀 단어(X-Telegram-Bot-Api-Secret-Token)가 맞아야 하고,
//         텔레그램은 허락된 대화방(TELEGRAM_ALLOWED_CHAT_ID)이어야 한다.
//
// 설정(Secrets): TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET, TELEGRAM_ALLOWED_CHAT_ID
// 배포할 때 'Verify JWT'는 끈다 — 텔레그램·중계는 로그인 토큰을 보내지 않는다.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js";

const BOT = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
const SECRET = Deno.env.get("TELEGRAM_WEBHOOK_SECRET") ?? "";
const ALLOWED = (Deno.env.get("TELEGRAM_ALLOWED_CHAT_ID") ?? "").trim();
// 아침 중계 글의 캡처를 보낼 부부방 주제(칸) 번호 — 없으면 General (2026-12-01)
const NEWS_THREAD = Number(Deno.env.get("TELEGRAM_NEWS_THREAD_ID") ?? "") || undefined;

const POST_WORDS = /^(올려|올려줘|ㅇㅋ|ok|오케이|업로드)\s*$/i;

// ── 붙여넣은 글 나누기 — src/lib/posts.ts의 stripCommand·parsePasted와 같은 규칙 ──
type Kind = "news" | "market";
const pad = (n: number) => String(n).padStart(2, "0");

function seoulToday(): Date {
  // 서버는 UTC — 한국 날짜로 맞춘다
  return new Date(Date.now() + 9 * 60 * 60 * 1000);
}

// 글 맨 앞·맨 끝의 짧은 부탁 한 줄("이렇게 바꿔서 올려")은 글이 아니다
const COMMAND_LINE = /^.{0,15}올려(줘|주세요)?[.!~ ]*$/;
// 부부방 글 끝에 중계가 붙이는 앱 링크 두 줄 — 카톡용이지 글 본문이 아니다
const APP_LINK = /\n*📱 지난 글은 모아불리[^\n]*(\n+https?:\/\/(www\.)?moabuli\.com\/news\S*)?/g;

function stripCommand(text: string): string {
  const lines = text.replace(/\r\n/g, "\n").replace(APP_LINK, "").split("\n");
  let end = -1;
  for (let i = lines.length - 1; i >= 0; i--) if (lines[i].trim()) { end = i; break; }
  if (end >= 0 && COMMAND_LINE.test(lines[end].trim())) lines.splice(end, 1);
  const start = lines.findIndex((l) => l.trim());
  if (start >= 0 && COMMAND_LINE.test(lines[start].trim())) lines.splice(start, 1);
  return lines.join("\n").trim();
}

// 날짜 줄: "[결영이네] 10월 2일" 또는 "10월 2일"
const DATE_LINE = /^\s*(\[[^\]]*\]\s*)?(\d{1,2})\s*월\s*(\d{1,2})\s*일\s*$/;

function parsePasted(text: string) {
  const today = seoulToday();
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const skip = () => {
    while (lines.length && !lines[0].trim()) lines.shift();
  };
  skip();
  let postDate =
    `${today.getUTCFullYear()}-${pad(today.getUTCMonth() + 1)}-${pad(today.getUTCDate())}`;
  const m = lines[0]?.match(DATE_LINE);
  if (m) {
    const mm = Number(m[2]);
    const dd = Number(m[3]);
    const year = mm > today.getUTCMonth() + 2 ? today.getUTCFullYear() - 1 : today.getUTCFullYear();
    postDate = `${year}-${pad(mm)}-${pad(dd)}`;
    lines.shift();
    skip();
  }
  const title = (lines.shift() ?? "").trim() || "오늘의 경제";
  skip();
  const body = lines.join("\n").trim();
  const kind: Kind = /증시|마감/.test(title) ? "market" : "news";
  return { kind, title, body, post_date: postDate };
}

/** 같은 날짜·같은 제목이 있으면 고친 글로 바꾸고, 없으면 새로 올린다 */
async function savePost(db: SupabaseClient, source: string) {
  const post = parsePasted(source);
  if (!post.body) return { ok: false as const, reason: "본문이 비어 있어요." };
  const { data: existing } = await db
    .from("posts")
    .select("id")
    .eq("post_date", post.post_date)
    .eq("title", post.title)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  let id: string | undefined = existing?.id;
  if (existing) {
    const { error } = await db.from("posts").update({ kind: post.kind, body: post.body }).eq("id", existing.id);
    if (error) return { ok: false as const, reason: error.message };
  } else {
    const { data, error } = await db.from("posts").insert(post).select("id").single();
    if (error) return { ok: false as const, reason: error.message };
    id = data.id;
  }
  if (post.kind === "news") await saveNewsMeta(db, post.body).catch(console.error);
  return { ok: true as const, replaced: !!existing, post, id: id as string };
}

// ── 기사 사진·언론사 (2026-10-06) — 앱 '오늘의 경제' 기사 카드에 쓴다 (supabase/news-meta.sql) ──
const URL_RE = /https?:\/\/[^\s<>"')\]]+/g;
const decode = (s: string) =>
  s.replace(/&#x3D;/g, "=").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

/** 처음 보는 기사 주소만 열어서 대표 사진(og:image)과 언론사 이름을 저장한다. 못 열면 다음 글 때 다시 */
async function saveNewsMeta(db: SupabaseClient, body: string) {
  const urls = [...new Set(body.match(URL_RE) ?? [])];
  if (!urls.length) return;
  const { data: have } = await db.from("news_meta").select("url").in("url", urls);
  const known = new Set((have ?? []).map((r: { url: string }) => r.url));
  const rows = await Promise.all(
    urls
      .filter((u) => !known.has(u))
      .map(async (url) => {
        try {
          const res = await fetch(url, {
            headers: { "user-agent": "Mozilla/5.0 (compatible; moabuli-news/1.0)" },
            signal: AbortSignal.timeout(8000),
          });
          if (!res.ok) return null;
          const html = await res.text();
          const pick = (re: RegExp) => {
            const m = html.match(re);
            return m ? decode(m[1]) : null;
          };
          let image = pick(/<meta property="og:image" content="([^"]+)"/);
          // 사진 없는 기사는 네이버 기본 그림이 온다 — 앱에서 빈칸으로 그리게 비워 둔다
          if (image?.includes("static.news/image/news/ogtag")) image = null;
          return { url, image, press: pick(/<meta name="twitter:creator" content="([^"]+)"/) };
        } catch {
          return null;
        }
      }),
  );
  const ok = rows.filter((r) => r !== null);
  if (ok.length) await db.from("news_meta").upsert(ok);
}

function kakaoText(original: string) {
  return `${original.trim()}\n\n📱 지난 글은 모아불리에서 모아 봐요\nhttps://moabuli.com/news`;
}

// ── 글 위쪽 캡처 + 그날 글 링크 (2026-12-01 결영: "캡처본 위쪽 한장이랑 링크 보내주면") ──
// news-card 함수가 그린 그림(1080x1350)을 받아 사진으로 올린다. 그림을 못 받으면 링크만.
const WEEK = "일월화수목금토";
function cardCaption(p: { title: string; post_date: string }, id: string) {
  const [y, m, d] = p.post_date.split("-").map(Number);
  const wd = WEEK[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${m}월 ${d}일 (${wd}) ${p.title}`;
}

// 링크만 든 메시지를 따로 보낸다 — 길게 눌러 복사해 카톡에 붙이면 미리보기 그림(가로판)이 같이 뜬다
// (2026-12-01 결영: "사진 저장도 해야 하고 링크 복사도 해야 해서 복잡")
async function sendLink(chatId: number | string, thread: number | undefined, id: string) {
  await fetch(`https://api.telegram.org/bot${BOT}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      ...(thread ? { message_thread_id: thread } : {}),
      text: `https://moabuli.com/news/${id}`,
      disable_web_page_preview: true,
    }),
  });
}

async function sendCard(
  chatId: number | string,
  thread: number | undefined,
  p: { title: string; post_date: string },
  id: string,
) {
  const caption = cardCaption(p, id);
  try {
    const img = await fetch(
      `${Deno.env.get("SUPABASE_URL")}/functions/v1/news-card?id=${id}&v=${Date.now()}`,
      { signal: AbortSignal.timeout(20000) },
    );
    if (!img.ok) throw new Error(`news-card ${img.status}`);
    const form = new FormData();
    form.append("chat_id", String(chatId));
    if (thread) form.append("message_thread_id", String(thread));
    form.append("caption", caption);
    form.append("photo", new Blob([await img.arrayBuffer()], { type: "image/png" }), "today.png");
    const res = await fetch(`https://api.telegram.org/bot${BOT}/sendPhoto`, { method: "POST", body: form });
    if (!res.ok) throw new Error(`sendPhoto ${res.status}`);
  } catch (err) {
    console.error(err);
    await fetch(`https://api.telegram.org/bot${BOT}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, ...(thread ? { message_thread_id: thread } : {}), text: caption }),
    });
  }
  await sendLink(chatId, thread, id).catch(console.error);
  // 카톡이 미리보기 그림을 바로 받게 미리 한 번 그려 둔다 (못 그려도 넘어간다)
  await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/news-card?id=${id}&size=og`, {
    signal: AbortSignal.timeout(15000),
  }).then((r) => r.arrayBuffer()).catch(() => {});
}

// 부부방에 주제(칸)가 켜져 있으면(2026-11-24) 받은 글이 있던 칸으로 답한다. 없으면 General
async function reply(chatId: number, thread: number | undefined, text: string, replyTo?: number) {
  await fetch(`https://api.telegram.org/bot${BOT}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      ...(thread ? { message_thread_id: thread } : {}),
      text,
      disable_web_page_preview: true,
      ...(replyTo ? { reply_parameters: { message_id: replyTo } } : {}),
    }),
  });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("ok");
  if (!SECRET || req.headers.get("x-telegram-bot-api-secret-token") !== SECRET) {
    return new Response("forbidden", { status: 403 });
  }

  const db = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  // 텔레그램은 200을 못 받으면 같은 메시지를 계속 다시 보낸다 — 실패해도 200으로 끝낸다
  try {
    const update = await req.json();

    // ① 중계가 부부방에 넘기면서 같이 보낸 글 — 검토 전에 먼저 올려 둔다
    if (update.relay) {
      const source = stripCommand(String(update.text ?? ""));
      if (source.length < 20) return Response.json({ ok: false, reason: "글이 너무 짧아요." });
      const r = await savePost(db, source);
      if (r.ok && ALLOWED) await sendCard(ALLOWED, NEWS_THREAD, r.post, r.id);
      return Response.json(r.ok ? { ok: true, replaced: r.replaced, title: r.post.title } : r);
    }

    // ② 텔레그램 부부방
    const msg = update.message ?? update.edited_message;
    if (!msg) return new Response("ok");
    const chatId: number = msg.chat.id;
    const thread: number | undefined = msg.is_topic_message ? msg.message_thread_id : undefined;
    const text: string = (msg.text ?? msg.caption ?? "").trim();

    // 처음 설정할 때 — 내 대화방 번호를 알려준다
    if (text === "/id" || text === "/start") {
      await reply(chatId, thread, `이 대화방 번호: ${chatId}\nSupabase의 TELEGRAM_ALLOWED_CHAT_ID에 넣어 주세요.`);
      return new Response("ok");
    }
    if (!ALLOWED || String(chatId) !== ALLOWED) return new Response("ok");

    // /card · 캡처 — 오늘 올라온 글마다 위쪽 캡처 + 링크를 다시 보낸다 (2026-12-01: 배포 전에 올라온 글, 놓친 날)
    if (/^\/?(card|캡처)(@\w+)?$/i.test(text)) {
      const t = seoulToday();
      const day = `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
      const { data: today } = await db
        .from("posts")
        .select("id,title,post_date")
        .eq("post_date", day)
        .neq("kind", "notice")
        .order("created_at", { ascending: true });
      if (!today?.length) await reply(chatId, thread, "오늘 올라온 글이 없어요.");
      for (const p of today ?? []) await sendCard(chatId, thread, p, p.id);
      return new Response("ok");
    }

    // 조회 — 최근 사흘 글을 몇 명이 열었는지 (2026-12-01 결영: "오늘 글 몇 명이나 봤는지")
    // 글 화면이 연 기기를 'news-<글 번호>'로 한 번씩 센다(src/lib/shareViews.ts). 미리보기만 본 사람은 안 센다.
    if (/^\/?(조회|조회수|views)(@\w+)?$/i.test(text)) {
      const from = new Date(seoulToday().getTime() - 2 * 86400000);
      const since = `${from.getUTCFullYear()}-${pad(from.getUTCMonth() + 1)}-${pad(from.getUTCDate())}`;
      const { data: posts } = await db
        .from("posts")
        .select("id,title,post_date")
        .gte("post_date", since)
        .neq("kind", "notice")
        .order("post_date", { ascending: false })
        .order("created_at", { ascending: true });
      if (!posts?.length) {
        await reply(chatId, thread, "최근 사흘 동안 올라온 글이 없어요.");
        return new Response("ok");
      }
      const lines: string[] = [];
      let day = "";
      for (const p of posts) {
        const { count } = await db
          .from("share_views")
          .select("*", { count: "exact", head: true })
          .eq("slug", `news-${p.id}`);
        if (p.post_date !== day) {
          day = p.post_date;
          lines.push("", `📅 ${cardCaption({ title: "", post_date: day }, "").trim()}`);
        }
        lines.push(`${p.title} · ${count ?? 0}명`);
      }
      await reply(chatId, thread, `👀 글을 열어 본 사람${lines.join("\n")}`);
      return new Response("ok");
    }

    // 방금 올린 글 지우기
    if (/^\/?(지워|삭제|undo)$/i.test(text)) {
      const { data } = await db
        .from("posts")
        .select("id,title")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!data) {
        await reply(chatId, thread, "지울 글이 없어요.");
      } else {
        await db.from("posts").delete().eq("id", data.id);
        await reply(chatId, thread, `🗑 지웠어요: ${data.title}`);
      }
      return new Response("ok");
    }

    // 답장으로 "올려" → 답장한 원래 글을 올린다. 아니면 보낸 글 자체를 올린다
    const source = stripCommand(POST_WORDS.test(text) ? (msg.reply_to_message?.text ?? "") : text);
    if (!source || source.length < 20) {
      await reply(
        chatId, thread,
        '올릴 글을 못 찾았어요. 뉴스 메시지에 "올려"라고 답장하거나, 고친 글을 통째로 보내 주세요.',
      );
      return new Response("ok");
    }

    const r = await savePost(db, source);
    if (!r.ok) {
      await reply(chatId, thread, `앱에 못 올렸어요: ${r.reason}`);
      return new Response("ok");
    }

    const [, mm, dd] = r.post.post_date.split("-");
    const head = r.replaced ? "✏️ 고친 글로 바꿨어요" : "✅ 앱에 올렸어요";
    await reply(
      chatId, thread,
      `${head} · ${Number(mm)}월 ${Number(dd)}일 ${r.post.title}\n잘못 올렸으면 "지워"라고 보내 주세요.\n\n아래 글을 길게 눌러 복사해서 카톡방에 붙여넣으세요 👇`,
      msg.message_id,
    );
    await sendCard(chatId, thread, r.post, r.id);
    await reply(chatId, thread, kakaoText(source));
  } catch (err) {
    console.error(err);
  }
  return new Response("ok");
});
