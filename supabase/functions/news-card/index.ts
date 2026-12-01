// 오늘의 경제 글 '위쪽 캡처' 그림 — Supabase Edge Function (2026-12-01)
//   GET /functions/v1/news-card?id=<글 번호>            → 1080x1350 (텔레그램·카톡 사진)
//   GET /functions/v1/news-card?id=<글 번호>&size=og    → 1200x630 (카톡 링크 미리보기)
// 텔레그램(telegram-post)이 부부방에 그날 글 링크와 같이 보내고, moabuli.com/news/<글 번호> 미리보기 그림으로도 쓴다.
// 오늘의 경제 글은 누구나 보는 공개 글이라 로그인 없이 연다 — 배포할 때 'Verify JWT'는 끈다.
import { createClient } from "npm:@supabase/supabase-js";
import { renderCard } from "./render.ts";

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const id = url.searchParams.get("id") ?? "";
  const size = url.searchParams.get("size") === "og" ? "og" : "story";
  if (!ID.test(id)) return new Response("글 번호가 없어요", { status: 400 });

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: post, error } = await db
    .from("posts")
    .select("title,body,post_date,kind")
    .eq("id", id)
    .maybeSingle();
  if (error || !post) return new Response("글을 찾을 수 없어요", { status: 404 });

  try {
    const png = await renderCard(post, size);
    return new Response(png, {
      headers: {
        "content-type": "image/png",
        // 글을 고치면 telegram-post가 주소 끝 v=를 바꿔 새로 받는다
        "cache-control": "public, max-age=3600",
      },
    });
  } catch (err) {
    console.error(err);
    return new Response("그림을 못 만들었어요", { status: 500 });
  }
});
