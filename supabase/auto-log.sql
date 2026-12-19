-- 결제 알림 자동 기록 (2026-12-19) — 아이폰 단축어·안드로이드 자동화 앱이 결제 알림 글을 보내면
-- Edge Function auto-log가 읽어서 '알림으로 온 결제' 확인함에 쌓는다. 바로 기록하지 않고
-- 기록 화면에서 한 번 눌러 확정한다(무심코 긁고 넘어가는 걸 한 번 멈추게).
--
-- 실행: Supabase SQL 편집기에서 이 파일 전체를 한 번 실행. 여러 번 실행해도 된다.

create extension if not exists pgcrypto with schema extensions;

-- 1) 사람마다 하나씩 주는 전용 키. 키 자체는 저장하지 않고 sha256만 둔다(DB가 새도 키는 못 씀).
create table if not exists public.auto_log_tokens (
  user_id uuid primary key references auth.users(id) on delete cascade,
  household_id uuid not null references public.households(id) on delete cascade,
  member_no smallint not null check (member_no in (1, 2)),
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
alter table public.auto_log_tokens enable row level security;
-- 앱에서는 '내 키가 있는지·언제 마지막으로 왔는지'만 본다. 만들기·지우기는 아래 함수로만.
drop policy if exists "auto_log_tokens_select" on public.auto_log_tokens;
create policy "auto_log_tokens_select" on public.auto_log_tokens
  for select using (user_id = auth.uid());

-- 2) 알림으로 온 결제 (확인 전). 알림 원문은 남기지 않는다 — 읽어 낸 값만.
create table if not exists public.auto_log_inbox (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  member_no smallint not null check (member_no in (1, 2)),
  amount bigint not null check (amount > 0),
  merchant text,
  -- 서버 키워드 사전으로 고른 큰 분류(식비·카페·배달…). 앱이 그 집 카테고리에 다시 맞춘다
  hint text,
  -- 결제 수단 이름(국민카드·카카오페이…)
  pay text,
  paid_at timestamptz not null,
  source text,
  status text not null default 'pending' check (status in ('pending', 'done', 'dismissed', 'cancelled')),
  created_at timestamptz not null default now()
);
create index if not exists auto_log_inbox_household
  on public.auto_log_inbox (household_id, status, paid_at desc);
alter table public.auto_log_inbox enable row level security;
-- 넣기는 Edge Function(service_role)만. 우리 집 사람은 보고·상태 바꾸고·지울 수 있다.
drop policy if exists "auto_log_inbox_select" on public.auto_log_inbox;
create policy "auto_log_inbox_select" on public.auto_log_inbox
  for select using (public.is_member(household_id));
drop policy if exists "auto_log_inbox_update" on public.auto_log_inbox;
create policy "auto_log_inbox_update" on public.auto_log_inbox
  for update using (public.is_member(household_id)) with check (public.is_member(household_id));
drop policy if exists "auto_log_inbox_delete" on public.auto_log_inbox;
create policy "auto_log_inbox_delete" on public.auto_log_inbox
  for delete using (public.is_member(household_id));

-- 3) 키 만들기 — 예전 키는 버리고 새 키를 한 번만 돌려준다(다시 볼 수 없음).
create or replace function public.issue_auto_log_token(hid uuid)
returns text
language plpgsql volatile security definer
set search_path = public, extensions
as $$
declare
  no smallint;
  tok text;
begin
  if auth.uid() is null then
    raise exception 'login required';
  end if;
  select member_no into no from household_members
    where household_id = hid and user_id = auth.uid() limit 1;
  if no is null then
    raise exception 'not a member';
  end if;
  tok := 'moa_' || encode(extensions.gen_random_bytes(24), 'hex');
  insert into auto_log_tokens (user_id, household_id, member_no, token_hash)
    values (auth.uid(), hid, no, encode(extensions.digest(tok, 'sha256'), 'hex'))
  on conflict (user_id) do update
    set household_id = excluded.household_id,
        member_no = excluded.member_no,
        token_hash = excluded.token_hash,
        created_at = now(),
        last_used_at = null;
  return tok;
end;
$$;
revoke all on function public.issue_auto_log_token(uuid) from public, anon;
grant execute on function public.issue_auto_log_token(uuid) to authenticated;

-- 4) 키 끄기
create or replace function public.revoke_auto_log_token()
returns void
language sql volatile security definer
set search_path = public
as $$
  delete from auto_log_tokens where user_id = auth.uid();
$$;
revoke all on function public.revoke_auto_log_token() from public, anon;
grant execute on function public.revoke_auto_log_token() to authenticated;
