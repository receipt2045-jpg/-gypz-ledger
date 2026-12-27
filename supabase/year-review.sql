-- ============================================================
-- 모아불리 — 부부 연말회고 (#/year-review, 2026-12-27)
-- Supabase 대시보드 > SQL Editor 에 붙여넣고 Run. 여러 번 실행해도 안전합니다.
--
-- 로그인 없이 링크로 시작하고, 로그인한 사람만 보관한다.
-- 표를 직접 읽고 쓰지 못하게 하고(RLS, 정책 없음) 아래 함수로만 다룬다. 링크의 번호(uuid)를 아는 사람만 들어온다.
-- 상대 답은 둘 다 끝난 뒤에만 돌려준다. 보관하지 않은 회고는 마지막으로 적은 날부터 60일 뒤 지운다.
-- ============================================================

begin;

create table if not exists public.year_reviews (
  id uuid primary key,
  year int not null check (year between 2026 and 2100),
  w jsonb not null default '[[],[],[],[]]',
  h jsonb not null default '[[],[],[],[]]',
  w_step int not null default 0 check (w_step between 0 and 4),
  h_step int not null default 0 check (h_step between 0 and 4),
  shared jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists year_reviews_created_idx on public.year_reviews (created_at);
create index if not exists year_reviews_updated_idx on public.year_reviews (updated_at);
alter table public.year_reviews enable row level security;

create table if not exists public.year_review_keeps (
  user_id uuid not null references auth.users(id) on delete cascade,
  review_id uuid not null references public.year_reviews(id) on delete cascade,
  role text not null check (role in ('w', 'h')),
  kept_at timestamptz not null default now(),
  primary key (user_id, review_id)
);
create index if not exists year_review_keeps_review_idx on public.year_review_keeps (review_id);
alter table public.year_review_keeps enable row level security;

-- 답 모양: 질문 4개, 질문마다 40자 이하 글 3개까지
create or replace function public.year_review_ok(a jsonb)
returns boolean
language plpgsql immutable
set search_path = public
as $$
declare q jsonb; s jsonb;
begin
  if a is null or jsonb_typeof(a) <> 'array' or jsonb_array_length(a) <> 4 then return false; end if;
  for q in select value from jsonb_array_elements(a) loop
    if jsonb_typeof(q) <> 'array' or jsonb_array_length(q) > 3 then return false; end if;
    for s in select value from jsonb_array_elements(q) loop
      if jsonb_typeof(s) <> 'string' or char_length(s #>> '{}') > 40 then return false; end if;
    end loop;
  end loop;
  return true;
end;
$$;

create or replace function public.year_review_get(p_id uuid, p_role text)
returns jsonb
language sql stable security definer
set search_path = public
as $$
  select jsonb_build_object(
    'year', year,
    'mine', case p_role when 'w' then w else h end,
    'myStep', case p_role when 'w' then w_step else h_step end,
    'theirStep', case p_role when 'w' then h_step else w_step end,
    'theirs', case when w_step = 4 and h_step = 4 then case p_role when 'w' then h else w end end,
    'shared', shared
  )
  from year_reviews where id = p_id and p_role in ('w', 'h');
$$;

-- 내 답 저장. 처음이면 회고를 새로 만든다
create or replace function public.year_review_save(p_id uuid, p_year int, p_role text, p_answers jsonb, p_step int)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
begin
  if p_id is null or p_role is null or p_role not in ('w', 'h') or p_step is null or p_step not between 0 and 4
     or not year_review_ok(p_answers) then
    raise exception 'bad_input';
  end if;
  if not exists (select 1 from year_reviews where id = p_id) then
    -- 장난으로 끝없이 만드는 것 막기
    if (select count(*) from year_reviews where created_at > now() - interval '1 hour') >= 5000 then
      raise exception 'busy';
    end if;
    insert into year_reviews (id, year) values (p_id, p_year) on conflict (id) do nothing;
  end if;
  if p_role = 'w' then
    update year_reviews set w = p_answers, w_step = greatest(w_step, p_step), updated_at = now() where id = p_id;
  else
    update year_reviews set h = p_answers, h_step = greatest(h_step, p_step), updated_at = now() where id = p_id;
  end if;
  return year_review_get(p_id, p_role);
end;
$$;

-- 같이 적는 칸 저장 — 보낸 칸만 바꾼다. 둘 다 끝난 뒤에만
create or replace function public.year_review_share(p_id uuid, p_role text, p_patch jsonb)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
begin
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' or exists (
    select 1 from jsonb_each(p_patch) e
    where e.key !~ '^(win[0-3]|goal[0-4]|who[0-4])$'
       or jsonb_typeof(e.value) <> 'string'
       or char_length(e.value #>> '{}') > 40
       or (e.key like 'who%' and e.value #>> '{}' not in ('b', 'w', 'h'))
  ) then
    raise exception 'bad_input';
  end if;
  update year_reviews set shared = shared || p_patch, updated_at = now()
  where id = p_id and w_step = 4 and h_step = 4;
  return year_review_get(p_id, p_role);
end;
$$;

-- 둘의 답 모두 지우기. 보관한 회고는 보관한 사람만 지운다
create or replace function public.year_review_delete(p_id uuid)
returns boolean
language plpgsql security definer
set search_path = public
as $$
begin
  if exists (select 1 from year_review_keeps where review_id = p_id)
     and not exists (select 1 from year_review_keeps where review_id = p_id and user_id = auth.uid()) then
    return false;
  end if;
  delete from year_reviews where id = p_id;
  return true;
end;
$$;

-- 로그인한 사람의 보관함에 넣기 — 둘 다 끝난 회고만
create or replace function public.year_review_keep(p_id uuid, p_role text)
returns boolean
language plpgsql security definer
set search_path = public
as $$
begin
  if auth.uid() is null or p_role is null or p_role not in ('w', 'h')
     or not exists (select 1 from year_reviews where id = p_id and w_step = 4 and h_step = 4) then
    return false;
  end if;
  insert into year_review_keeps (user_id, review_id, role) values (auth.uid(), p_id, p_role)
  on conflict (user_id, review_id) do update set role = excluded.role;
  return true;
end;
$$;

create or replace function public.year_review_kept()
returns table (id uuid, year int, role text)
language sql stable security definer
set search_path = public
as $$
  select r.id, r.year, k.role
  from year_review_keeps k join year_reviews r on r.id = k.review_id
  where k.user_id = auth.uid()
  order by r.year desc, k.kept_at desc;
$$;

create or replace function public.year_review_cleanup()
returns void
language sql security definer
set search_path = public
as $$
  delete from year_reviews r
  where r.updated_at < now() - interval '60 days'
    and not exists (select 1 from year_review_keeps k where k.review_id = r.id);
$$;

revoke all on function public.year_review_cleanup() from public, anon, authenticated;
revoke all on function public.year_review_keep(uuid, text) from public, anon;
revoke all on function public.year_review_kept() from public, anon;
grant execute on function public.year_review_get(uuid, text) to anon, authenticated;
grant execute on function public.year_review_save(uuid, int, text, jsonb, int) to anon, authenticated;
grant execute on function public.year_review_share(uuid, text, jsonb) to anon, authenticated;
grant execute on function public.year_review_delete(uuid) to anon, authenticated;
grant execute on function public.year_review_keep(uuid, text) to authenticated;
grant execute on function public.year_review_kept() to authenticated;

commit;

-- 매일 새벽 4시 17분(한국)에 60일 지난 회고를 지운다
create extension if not exists pg_cron;
select cron.unschedule(jobid) from cron.job where jobname = 'year-review-cleanup';
select cron.schedule('year-review-cleanup', '17 19 * * *', 'select public.year_review_cleanup()');

-- 확인용 — year_review_keeps, year_reviews 두 줄이 나오면 성공
select table_name from information_schema.tables
where table_schema = 'public' and table_name in ('year_reviews', 'year_review_keeps')
order by table_name;
