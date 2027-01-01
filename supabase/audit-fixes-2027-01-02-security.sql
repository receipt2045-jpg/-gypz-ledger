-- 2027-01-02 점검 리포트 고치기 — 보안-4·5·10 (앱보다 먼저 실행해도, 나중에 실행해도 괜찮다)
-- 여러 번 실행해도 괜찮다. 한 번에(트랜잭션) 적용한다.

begin;

-- ── 보안-4: 상담 신청 횟수 제한 ─────────────────────────────────────────────
-- 로그인 없이 넣는 표라 장난으로 수백 건을 넣으면 텔레그램도 수백 개가 왔다.
-- 접속 주소는 남기지 않는다(개인정보를 더 모으지 않게). 같은 연락처 1시간 3건, 전체 1시간 30건까지.
create or replace function public.consult_requests_limit()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  c text := regexp_replace(lower(new.contact), '[\s\-]', '', 'g');
begin
  if (select auth.role()) = 'service_role' then return new; end if;
  -- 넣는 시각을 꾸며 제한을 피하지 못하게
  new.created_at := now();
  new.notified_at := null;
  new.ended_at := null;
  -- 동시에 여러 건이 들어와도 차례로 센다
  perform pg_advisory_xact_lock(hashtext('consult_requests_limit'));
  if (select count(*) from public.consult_requests r
       where r.created_at > now() - interval '1 hour'
         and regexp_replace(lower(r.contact), '[\s\-]', '', 'g') = c) >= 3
     or (select count(*) from public.consult_requests r
          where r.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'consult_too_many' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function public.consult_requests_limit() from public, anon, authenticated;

-- ── 보안-5: 상담이 끝나고 1년 뒤 지우기 (개인정보처리방침 3항에 적은 약속) ──────────
alter table public.consult_requests add column if not exists ended_at timestamptz;
-- 이미 끝난 상담은 언제 끝났는지 몰라서 오늘부터 1년을 센다
update public.consult_requests set ended_at = now()
 where status in ('done', 'canceled') and ended_at is null;

create or replace function public.consult_requests_ended()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status in ('done', 'canceled') then
    if old.status not in ('done', 'canceled') or old.ended_at is null then new.ended_at := now(); end if;
  else
    new.ended_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists consult_requests_limit on public.consult_requests;
create trigger consult_requests_limit before insert on public.consult_requests
  for each row execute function public.consult_requests_limit();
drop trigger if exists consult_requests_ended on public.consult_requests;
create trigger consult_requests_ended before update of status on public.consult_requests
  for each row execute function public.consult_requests_ended();

create or replace function public.consult_requests_cleanup()
returns void
language sql security definer
set search_path = ''
as $$
  delete from public.consult_requests where ended_at < now() - interval '1 year';
$$;
revoke all on function public.consult_requests_cleanup() from public, anon, authenticated;

-- ── 보안-4: 로그인 전 단계 기록·자료 조회수도 한꺼번에 쏟아 넣지 못하게 ──────────────
-- 넘치면 오류 없이 안 센다 (화면엔 아무 일 없다)
create or replace function public.start_events_limit()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  new.created_at := now();
  if (select count(*) from public.start_events e where e.created_at > now() - interval '1 hour') >= 3000 then
    return null;
  end if;
  return new;
end;
$$;
revoke all on function public.start_events_limit() from public, anon, authenticated;
drop trigger if exists start_events_limit on public.start_events;
create trigger start_events_limit before insert on public.start_events
  for each row execute function public.start_events_limit();

create index if not exists share_views_first_at on public.share_views (first_at);
create or replace function public.record_share_view(p_slug text, p_viewer uuid)
returns void
language sql security definer
set search_path = public
as $$
  insert into share_views (slug, viewer)
  select p_slug, p_viewer
  where p_slug ~ '^[a-z0-9-]{1,60}$'
    and (select count(*) from share_views where first_at > now() - interval '1 hour') < 20000
  on conflict (slug, viewer) do nothing;
$$;

-- ── 보안-10: 운영자인지 서버가 알려 주기 — 앱 안에 운영자 이메일을 적어 두지 않게 ──────
-- 글 올리기(posts)·소식 알림(push) 정책과 같은 계정이다. 화면에 버튼을 보일지만 정하고, 진짜 막는 건 그 정책들이다.
create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) = 'receipt2045@gmail.com';
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

commit;

-- 매일 새벽 4시 27분(한국)에 1년 지난 상담 정보를 지운다
create extension if not exists pg_cron;
select cron.unschedule(jobid) from cron.job where jobname = 'consult-cleanup';
select cron.schedule('consult-cleanup', '27 19 * * *', 'select public.consult_requests_cleanup()');

-- 확인용 — consult-cleanup 한 줄이 나오면 성공
select jobname, schedule from cron.job where jobname = 'consult-cleanup';
