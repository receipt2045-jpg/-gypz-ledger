-- 보안 점검 나머지 고치기 (2026-12-08) — 보고서 security-audit run-1 4절 6·9·11~17번
-- 결영 할 일판 답 「나머지 모두」. 여러 번 실행해도 괜찮다. 한 번에(트랜잭션) 적용한다.
-- (5·10·13·18·19번은 앱 코드, 7·15·16번 일부는 Edge Function 쪽에서 함께 고쳤다)

begin;

-- ── 6번: 리포트 신청 때 '결제 확인' 같은 운영자 칸을 사용자가 넣지 못하게 ──────────
-- 예전엔 INSERT 정책이 사람·가구만 확인해서 status='paid', paid_at을 직접 넣을 수 있었다.
create or replace function public.report_requests_before_insert()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.status := 'requested';
    new.paid_at := null;
    new.sent_at := null;
    new.revoked_at := null;
    new.consent_at := now();
    new.created_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists report_requests_before_insert on public.report_requests;
create trigger report_requests_before_insert before insert on public.report_requests
  for each row execute function public.report_requests_before_insert();

-- ── 9번: 탈퇴할 때 내 가치관 답변·리포트 신청도 바로 지운다 ─────────────────────
-- (delete-account 함수가 로그인 계정까지 지우면 cascade로도 지워지지만, 계정 삭제가 실패해도 남지 않게)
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

-- ── 11번: 주식 일지 기록을 고칠 때도 '내가 쓴 것'만 ─────────────────────────────
drop policy if exists "stock_entries_update" on public.stock_entries;
create policy "stock_entries_update" on public.stock_entries
  for update
  using (public.is_member(household_id) and member_no = public.my_member_no(household_id))
  with check (public.is_member(household_id) and member_no = public.my_member_no(household_id));

-- ── 12번: 익명 질문의 쓴 사람 계정 id(user_id)를 아무도 못 읽게 ─────────────────
-- 앱은 '내 글'을 이 함수로 가린다 (lib/qna.ts myQuestionIds)
create or replace function public.my_question_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.questions where auth.uid() is not null and user_id = auth.uid();
$$;
revoke all on function public.my_question_ids() from public, anon;
grant execute on function public.my_question_ids() to authenticated;

revoke select on public.questions from anon, authenticated;
grant select (id, category, title, body, nickname, consent_at, hidden, answered, created_at, notified_at)
  on public.questions to anon, authenticated;

-- ── 13번: 상담 신청 추가 정보는 객체 모양만 ───────────────────────────────────
alter table public.consult_requests drop constraint if exists consult_requests_details_object;
alter table public.consult_requests add constraint consult_requests_details_object
  check (details is null or jsonb_typeof(details) = 'object');

-- ── 15번: 가계부 항목은 목록 모양만 (한 집의 이상한 데이터가 전체 비교를 멈추지 않게) ──
alter table public.ledgers drop constraint if exists ledgers_items_array;
alter table public.ledgers add constraint ledgers_items_array
  check (jsonb_typeof(items) = 'array');

-- ── 14·15번: 고정비 비교 — 가짜 집으로 남의 금액을 알아내기 어렵게, 이상한 값은 건너뛰기 ──
-- - 만든 지 14일 넘은 가계부만 센다 (가짜 집을 한꺼번에 만들어 표본을 채우기 어렵게)
-- - 가운데 금액은 만 원 단위로, 순위는 10% 단위로 (정확한 남의 값이 새지 않게)
-- - 숫자가 아닌 금액·목록이 아닌 항목은 건너뛴다
create or replace function public.fixed_cost_benchmark()
 returns table(category text, n integer, my_amount numeric, median_amount numeric, rank_pct integer, band text)
 language sql
 stable security definer
 set search_path to ''
as $function$
  with me as (
    select household_id from public.household_members where user_id = auth.uid()
  ),
  base as (
    select distinct on (l.household_id) l.household_id, l.items, l.closed
      from public.ledgers l
      join public.households h on h.id = l.household_id
     where jsonb_typeof(l.items) = 'array'
       and jsonb_array_length(l.items) > 0
       and (h.created_at < now() - interval '14 days'
            or l.household_id in (select household_id from me))
     order by l.household_id, l.ym desc
  ),
  flat as (
    select b.household_id,
           e->>'group'    as grp,
           e->>'category' as cat,
           case when b.closed then (e->>'actual')::numeric
                else (e->>'planned')::numeric end as amt
      from base b, jsonb_array_elements(b.items) e
     where jsonb_typeof(e) = 'object'
       and jsonb_typeof(case when b.closed then e->'actual' else e->'planned' end) = 'number'
  ),
  inc as (
    select household_id, sum(amt) as income from flat where grp = 'income' group by 1
  ),
  fx as (
    select household_id, cat, sum(amt) as amount from flat where grp = 'fixed' group by 1, 2
  ),
  joined as (
    select fx.household_id, fx.cat, fx.amount, fx.amount / i.income as ratio
      from fx join inc i using (household_id)
     where i.income > 0 and fx.amount > 0
  ),
  agg as (
    select cat,
           count(*)::int as n,
           percentile_cont(0.5) within group (order by amount) as median_amount,
           percentile_cont(0.5) within group (order by ratio)  as median_ratio
      from joined group by cat
  ),
  mine as (
    select j.cat, j.amount, j.ratio
      from joined j join me on me.household_id = j.household_id
  )
  select a.cat,
         a.n,
         m.amount,
         case when a.n >= 20 then round(a.median_amount::numeric, -4) end,
         case when a.n >= 50 then (
           select greatest(10, least(100, round(((count(*) + 1) * 100.0 / (a.n + 1)) / 10) * 10))::int
             from joined j2
            where j2.cat = a.cat and j2.ratio > m.ratio
         ) end,
         case when a.n >= 20 then
           case when m.ratio > a.median_ratio * 1.2 then 'high'
                when m.ratio < a.median_ratio * 0.8 then 'low'
                else 'mid' end
         end
    from agg a
    join mine m on m.cat = a.cat;
$function$;

-- ── 16번: 캡처 읽기 하루 횟수 — 세기와 적기를 한 번에 (동시에 여러 번 보내도 한도 안) ──
create or replace function public.take_capture_quota(p_user uuid, p_limit int)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  used int;
begin
  if p_user is null then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtext('capture:' || p_user::text));
  select count(*) into used
    from stock_capture_log
   where user_id = p_user and created_at >= now() - interval '24 hours';
  if used >= p_limit then
    return false;
  end if;
  insert into stock_capture_log (user_id) values (p_user);
  return true;
end;
$$;
revoke all on function public.take_capture_quota(uuid, int) from public, anon, authenticated;
grant execute on function public.take_capture_quota(uuid, int) to service_role;

-- ── 17번: 알림 토큰은 한 사람당 최근 5개까지 ──────────────────────────────────
create or replace function public.register_push_token(p_token text, p_platform text default 'android')
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception '로그인이 필요해요';
  end if;
  if p_token is null or char_length(p_token) < 20 or char_length(p_token) > 4096 then
    raise exception '알림 토큰이 올바르지 않아요';
  end if;
  insert into push_tokens (token, user_id, platform, updated_at)
  values (p_token, auth.uid(), p_platform, now())
  on conflict (token) do update
    set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
  -- 폰을 여러 번 바꿔도 남는 건 최근 5개 — 한 계정이 토큰을 잔뜩 넣어 다른 사람 알림을 밀어내지 못하게
  delete from push_tokens
   where user_id = auth.uid()
     and token not in (
       select token from push_tokens where user_id = auth.uid()
        order by updated_at desc limit 5
     );
end;
$$;

commit;
