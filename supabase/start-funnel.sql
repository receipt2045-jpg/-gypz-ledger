-- 처음 쓰는 사람이 어디서 그만두는지 세기 (2026-12-12, 결영이네: "처음 쓰는 사람들이 쓰기 어렵다는 말이 많다")
-- 가입 → 가계부 만들기 → 첫 기록 → 첫 예산 → 첫 자산 → 일주일 뒤에도 기록, 이 단계마다 몇 명이 오는지 주별로 센다.
-- 가입한 뒤 단계는 이미 있는 표(가입·가계부·기록·예산·자산)에서 센다 — 새로 남기는 건 없다.
-- 로그인 전 단계(예시 보기·로그인 없이 쓰기)만 start_events에 '몇 번'만 남긴다. 누가 했는지는 남기지 않는다.
-- 여러 번 실행해도 괜찮다.

-- 1) 로그인 전 단계 — 기기마다 단계별로 한 번만 보낸다(앱이 기억). 사람을 알 수 있는 값은 없다
create table if not exists public.start_events (
  id bigint generated always as identity primary key,
  step text not null check (step in ('preview', 'guest_start', 'guest_first_record', 'guest_login_click')),
  created_at timestamptz not null default now()
);
create index if not exists start_events_created on public.start_events (created_at desc);

alter table public.start_events enable row level security;

drop policy if exists "start events insert" on public.start_events;
create policy "start events insert" on public.start_events
  for insert to anon, authenticated
  with check (true);
-- 읽기 정책은 없다 — 아래 운영자 함수로만 본다

-- 2) 운영자 전용 — 주별 단계 수 (설정 > 처음 쓰는 사람 흐름 🔒)
create or replace function public.admin_start_funnel(weeks int default 8)
returns table (
  week date,
  previews int,
  guest_starts int,
  guest_records int,
  guest_login_clicks int,
  signed_up int,
  made_household int,
  first_record int,
  first_budget int,
  first_asset int,
  back_after_week int
)
language plpgsql stable security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if not public.is_staff() then
    raise exception 'staff only';
  end if;

  return query
  with wk as (
    select generate_series(
      date_trunc('week', (now() at time zone 'Asia/Seoul')) - make_interval(weeks => greatest(weeks, 1) - 1),
      date_trunc('week', (now() at time zone 'Asia/Seoul')),
      interval '1 week'
    )::date as week
  ),
  ev as (
    select date_trunc('week', e.created_at at time zone 'Asia/Seoul')::date as week, e.step
    from public.start_events e
  ),
  u as (
    select
      date_trunc('week', au.created_at at time zone 'Asia/Seoul')::date as week,
      au.created_at,
      hm.household_id,
      hm.member_no
    from auth.users au
    left join public.household_members hm on hm.user_id = au.id
  ),
  steps as (
    select
      u.week,
      u.household_id is not null as has_home,
      exists (
        select 1 from public.confessions c
        where c.household_id = u.household_id and c.member_no = u.member_no
      ) as recorded,
      exists (
        select 1 from public.ledgers l
        where l.household_id = u.household_id and jsonb_array_length(l.items) > 0
      ) as budgeted,
      exists (
        select 1 from public.snapshots s
        where s.household_id = u.household_id and jsonb_array_length(s.items) > 0
      ) as assets,
      exists (
        select 1 from public.confessions c
        where c.household_id = u.household_id and c.member_no = u.member_no
          and c.created_at >= u.created_at + interval '7 days'
      ) as came_back
    from u
  )
  select
    wk.week,
    (select count(*) from ev where ev.week = wk.week and ev.step = 'preview')::int,
    (select count(*) from ev where ev.week = wk.week and ev.step = 'guest_start')::int,
    (select count(*) from ev where ev.week = wk.week and ev.step = 'guest_first_record')::int,
    (select count(*) from ev where ev.week = wk.week and ev.step = 'guest_login_click')::int,
    (select count(*) from steps where steps.week = wk.week)::int,
    (select count(*) from steps where steps.week = wk.week and has_home)::int,
    (select count(*) from steps where steps.week = wk.week and recorded)::int,
    (select count(*) from steps where steps.week = wk.week and budgeted)::int,
    (select count(*) from steps where steps.week = wk.week and assets)::int,
    (select count(*) from steps where steps.week = wk.week and came_back)::int
  from wk
  order by wk.week desc;
end;
$$;

revoke all on function public.admin_start_funnel(int) from public;
grant execute on function public.admin_start_funnel(int) to authenticated;
