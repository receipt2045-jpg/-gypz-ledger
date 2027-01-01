-- ============================================================
-- gypz-ledger: 부부 가계부 스키마
-- Supabase SQL Editor에 전체를 붙여넣고 Run 하면 됩니다.
-- ============================================================

-- 1) 가구(부부 한 쌍 = 가구 하나)
create table public.households (
  id uuid primary key default gen_random_uuid(),
  invite_code text not null unique default upper(encode(gen_random_bytes(4), 'hex')),
  member1_name text not null default '남편',
  member2_name text not null default '아내',
  member1_color text,
  member2_color text,
  category_aliases jsonb not null default '{}', -- 줄글 고백 학습 별칭 (단어 → 카테고리)
  child_names jsonb not null default '[]'::jsonb,
  target_net_worth bigint not null default 1000000000,
  start_year int not null default date_part('year', now()),
  -- 모을 돈 목표 {amount, targetYm, name?, role1?, role2?, reason?, createdYm?}. 없으면 로드맵이 입력 화면을 띄운다
  goal jsonb,
  -- 매달 나가는 돈·할부 목록 (household-monthly-spends.sql)
  monthly_spends jsonb,
  categories jsonb not null default '{
    "income": ["주수입", "부수입", "투자수익", "기타"],
    "saving": ["주택청약", "예금", "적금", "연금", "목적저금", "기타"],
    "investment": ["주식", "부동산", "코인", "기타"],
    "fixed": ["보험", "통신", "용돈", "주거", "구독", "기타"],
    "variable": ["식비", "외식", "배달", "카페", "교통", "생활용품", "건강", "육아", "꾸밈", "자기계발", "여행", "자동차", "문화생활", "세금", "반려견", "경조사", "기타"]
  }'::jsonb,
  created_at timestamptz not null default now()
);

-- 2) 가구 멤버 (로그인 계정 <-> 가구 연결, 최대 2명)
create table public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  member_no smallint not null check (member_no in (1, 2)),
  created_at timestamptz not null default now(),
  primary key (household_id, user_id),
  unique (household_id, member_no),
  unique (user_id) -- 한 계정은 하나의 가구에만 속함
);

-- 3) 월간 가계부 (한 달 = 한 행, 수입/지출 항목은 items JSON에)
create table public.ledgers (
  household_id uuid not null references public.households(id) on delete cascade,
  ym text not null check (ym ~ '^[0-9]{4}-[0-9]{2}$'),
  items jsonb not null default '[]'::jsonb,
  closed boolean not null default false,
  settled_members jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (household_id, ym)
);

-- 4) 자산 스냅샷 (한 달 = 한 행, 계좌 목록은 items JSON에)
create table public.snapshots (
  household_id uuid not null references public.households(id) on delete cascade,
  ym text not null check (ym ~ '^[0-9]{4}-[0-9]{2}$'),
  items jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (household_id, ym)
);

-- 5) 경조사/연간비 기록
create table public.occasions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  date date not null,
  category text not null,
  title text not null,
  amount bigint not null default 0,
  created_at timestamptz not null default now()
);

-- 6) 일일 고백 (원팀가계부 — 습관·잔소리용 로그, 월간 정산과 독립)
create table public.confessions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  member_no smallint not null check (member_no in (1, 2)),
  category text not null,
  kind text not null check (kind in ('income', 'saving', 'investment', 'fixed', 'variable')),
  -- 0원 = 무지출 기록 (안 쓴 날도 남겨야 연속이 안 끊긴다)
  amount bigint not null check (amount >= 0),
  note text,
  -- 공동 지출 표시. member_no에는 적은 사람이 들어간다(정산은 사람별이라)
  shared boolean not null default false,
  created_at timestamptz not null default now()
);
create index confessions_household_created on public.confessions (household_id, created_at desc);

-- 7) 사용자 의견 (운영자 전용 열람 — 가구 데이터와 무관)
create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  rating smallint check (rating between 1 and 5),
  message text not null,
  screen text,
  app_version text,
  created_at timestamptz not null default now()
);
create index if not exists feedback_created on public.feedback (created_at desc);

-- ============================================================
-- RLS(행 수준 보안): 자기 가구 데이터만 읽고 쓸 수 있음
-- ============================================================

-- 멤버십 확인 함수 (정책 안에서 재귀 없이 쓰기 위해 security definer)
create or replace function public.is_member(hid uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from household_members
    where household_id = hid and user_id = auth.uid()
  );
$$;

alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.ledgers enable row level security;
alter table public.snapshots enable row level security;
alter table public.occasions enable row level security;

-- households: 멤버만 조회/수정 (생성·참여는 아래 RPC 함수로만)
create policy "households_select" on public.households
  for select using (public.is_member(id));
create policy "households_update" on public.households
  for update using (public.is_member(id)) with check (public.is_member(id));

-- household_members: 자기 가구 멤버 목록만 조회 (등록은 RPC로만)
create policy "members_select" on public.household_members
  for select using (public.is_member(household_id));

-- ledgers / snapshots / occasions: 멤버만 모든 작업 가능
create policy "ledgers_all" on public.ledgers
  for all using (public.is_member(household_id)) with check (public.is_member(household_id));
create policy "snapshots_all" on public.snapshots
  for all using (public.is_member(household_id)) with check (public.is_member(household_id));
create policy "occasions_all" on public.occasions
  for all using (public.is_member(household_id)) with check (public.is_member(household_id));
-- confessions: 우리 가구 사람이면 읽고 쓴다.
-- 한 사람이 부부 지출을 몰아서 적는 집이 대부분이라 배우자 몫도 대신 적을 수 있어야 한다.
-- 그래서 '내 번호로만' 제한은 뺐다(my_member_no 함수는 다른 곳에서 계속 쓴다).
create or replace function public.my_member_no(hid uuid)
returns smallint
language sql stable security definer
set search_path = public
as $$
  select member_no from household_members
  where household_id = hid and user_id = auth.uid()
  limit 1;
$$;

alter table public.confessions enable row level security;
create policy "confessions_select" on public.confessions
  for select using (public.is_member(household_id));
create policy "confessions_insert" on public.confessions
  for insert with check (public.is_member(household_id));
create policy "confessions_update" on public.confessions
  for update using (public.is_member(household_id))
  with check (public.is_member(household_id));
create policy "confessions_delete" on public.confessions
  for delete using (public.is_member(household_id));

-- feedback: 로그인 사용자는 '보내기'만 가능. 읽기 정책이 없으므로
-- 앱에서는 아무도 조회할 수 없고, 운영자는 대시보드(service_role)로만 확인.
alter table public.feedback enable row level security;
drop policy if exists "feedback_insert" on public.feedback;
create policy "feedback_insert" on public.feedback
  for insert to authenticated with check (auth.uid() = user_id);

-- ============================================================
-- RPC 함수: 가구 만들기 / 초대 코드로 참여하기
-- ============================================================

create or replace function public.create_household()
returns public.households
language plpgsql security definer
set search_path = public
as $$
declare
  h public.households;
begin
  if auth.uid() is null then
    raise exception '로그인이 필요해요';
  end if;
  if exists (select 1 from household_members where user_id = auth.uid()) then
    raise exception '이미 가계부에 연결된 계정이에요';
  end if;
  insert into households default values returning * into h;
  insert into household_members (household_id, user_id, member_no)
  values (h.id, auth.uid(), 1);
  return h;
end;
$$;

-- 아래 네 함수는 security-fix-2026-11-26 · 12-08 내용과 같다 (2027-01-02에 맞춤)
-- 틀린 초대 코드 시도 기록 (정책 없음 = 앱에서 직접 못 읽고 못 쓴다. 아래 함수만 쓴다)
create table if not exists public.invite_attempts (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists invite_attempts_user_time on public.invite_attempts (user_id, created_at);
alter table public.invite_attempts enable row level security;
revoke all on public.invite_attempts from anon, authenticated;

create or replace function public.invite_guard()
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  delete from invite_attempts where user_id = auth.uid() and created_at < now() - interval '2 days';
  if (select count(*) from invite_attempts
      where user_id = auth.uid() and created_at > now() - interval '1 hour') >= 10 then
    raise exception '초대 코드를 여러 번 틀렸어요. 1시간 뒤에 다시 해 주세요';
  end if;
  if (select count(*) from invite_attempts
      where user_id = auth.uid() and created_at > now() - interval '1 day') >= 30 then
    raise exception '초대 코드를 너무 많이 틀렸어요. 내일 다시 해 주세요';
  end if;
end;
$$;
revoke all on function public.invite_guard() from public, anon, authenticated;

create or replace function public.join_household(code text)
returns public.households
language plpgsql security definer
set search_path = public
as $$
declare
  h public.households;
  cnt int;
begin
  if auth.uid() is null then
    raise exception '로그인이 필요해요';
  end if;
  if exists (select 1 from household_members where user_id = auth.uid()) then
    raise exception '이미 가계부에 연결된 계정이에요';
  end if;
  perform invite_guard();
  select * into h from households where invite_code = upper(trim(code));
  if h.id is null then
    insert into invite_attempts (user_id) values (auth.uid());
    return null; -- 틀린 코드: 시도 기록을 남기려고 오류 대신 빈 결과
  end if;
  select count(*) into cnt from household_members where household_id = h.id;
  if cnt >= 2 then
    raise exception '이 가계부에는 이미 두 명이 연결되어 있어요';
  end if;
  insert into household_members (household_id, user_id, member_no)
  values (h.id, auth.uid(), 2);
  return h;
end;
$$;

create or replace function public.switch_household(code text)
returns public.households
language plpgsql security definer
set search_path = public
as $$
declare
  h public.households;
  mine uuid;
  cnt int;
  mycnt int;
  slot smallint;
begin
  if auth.uid() is null then
    raise exception '로그인이 필요해요';
  end if;
  perform invite_guard();
  select * into h from households where invite_code = upper(trim(code));
  if h.id is null then
    insert into invite_attempts (user_id) values (auth.uid());
    return null; -- 틀린 코드: 시도 기록을 남기려고 오류 대신 빈 결과
  end if;
  select household_id into mine from household_members where user_id = auth.uid();
  if mine = h.id then
    raise exception '이미 이 가계부에 연결돼 있어요';
  end if;
  select count(*) into cnt from household_members where household_id = h.id;
  if cnt >= 2 then
    raise exception '이 가계부에는 이미 두 명이 연결되어 있어요';
  end if;
  if mine is not null then
    select count(*) into mycnt from household_members where household_id = mine;
    if mycnt > 1 then
      raise exception '지금 가계부를 배우자와 함께 쓰고 있어서 옮길 수 없어요';
    end if;
    delete from households where id = mine; -- 혼자 쓰던 가계부 — on delete cascade로 기록도 함께 지운다
  end if;
  slot := case when exists (select 1 from household_members where household_id = h.id and member_no = 1)
               then 2 else 1 end;
  insert into household_members (household_id, user_id, member_no)
  values (h.id, auth.uid(), slot);
  return h;
end;
$$;

-- 회원 탈퇴: 내 멤버십 제거 → 혼자 남은 가구는 통째 삭제(연쇄로 모든 데이터 파기)
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  hid uuid;
  remaining int;
begin
  if auth.uid() is null then
    raise exception '로그인이 필요해요';
  end if;
  delete from household_values where user_id = auth.uid();
  delete from report_requests where user_id = auth.uid();
  select household_id into hid from household_members where user_id = auth.uid();
  if hid is not null then
    delete from household_members where household_id = hid and user_id = auth.uid();
    select count(*) into remaining from household_members where household_id = hid;
    if remaining = 0 then
      delete from households where id = hid;
    else
      update households
         set invite_code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))
       where id = hid;
    end if;
  end if;
end;
$function$;

grant execute on function public.create_household() to authenticated;
revoke all on function public.join_household(text) from public, anon;
revoke all on function public.switch_household(text) from public, anon;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.join_household(text) to authenticated;
grant execute on function public.switch_household(text) to authenticated;
grant execute on function public.delete_my_account() to authenticated;
