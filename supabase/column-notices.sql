-- 칼럼 텔레그램 알림을 같은 번호로 두 번 보내지 않게 (2026-12-21, functions/column-notify)
-- RLS만 켜고 정책은 없다 = 앱·바깥에선 못 읽고 못 쓴다. 함수(service role)만 쓴다.
-- 여러 번 실행해도 괜찮다.
create table if not exists public.column_notices (
  id integer primary key,
  sent_at timestamptz not null default now()
);
alter table public.column_notices enable row level security;

-- 이미 올라간 칼럼은 보낸 것으로 쳐 둔다 — 알림을 켠 뒤 예전 칼럼이 한꺼번에 나가지 않게
insert into public.column_notices (id) values (100018) on conflict do nothing;
