-- 점검 고치기 (2027-01-02): 계산-4 자리 바꾸기, 계산-20·보안-10 리포트 동의 철회
-- 여러 번 실행해도 괜찮다. 한 번에(트랜잭션) 적용한다.
-- 이 SQL을 돌리기 전에도 앱은 그대로 쓸 수 있다.
--   자리 바꾸기는 앱이 나눠서 바꾸고(끊기면 이어서), 동의 철회는 예전 함수가 그대로 돈다.

begin;

-- ── 계산-4: 구성원 1·2 자리 바꾸기를 한 번에 ─────────────────────
-- 예전엔 앱이 기록을 나눠서 고쳐서, 중간에 끊기면 반만 바뀌었다.
-- UPDATE 하나라 전부 바뀌거나 전부 안 바뀐다. 바꾼 건수를 돌려준다.
create or replace function public.swap_confession_members(hid uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  if not is_member(hid) then
    raise exception '우리집 가계부가 아니에요' using errcode = '42501';
  end if;
  update confessions
     set member_no = 3 - member_no,
         card_owner = 3 - card_owner  -- 비어 있으면(null) 그대로 비어 있다
   where household_id = hid;
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.swap_confession_members(uuid) from public;
revoke all on function public.swap_confession_members(uuid) from anon;
grant execute on function public.swap_confession_members(uuid) to authenticated;

-- ── 계산-20, 보안-10: 리포트 열람 동의 철회 ──────────────────────
-- 상태는 requested(신청) → paid(결제) → writing(작성 중) → done(전달) / canceled(취소).
-- 예전엔 결제가 끝난 신청까지 '취소됨'으로 바꿨다. 이제 결제 전(requested)일 때만 취소로 바꾸고,
-- 그 뒤 상태는 그대로 둔 채 동의만 거둔다. 만들던 초안도 같이 지운다.
create or replace function public.revoke_report_consent(request_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  rid uuid;
begin
  update report_requests r
     set revoked_at = now(),
         status = case when r.status = 'requested' and r.paid_at is null then 'canceled' else r.status end
   where r.id = revoke_report_consent.request_id
     and r.revoked_at is null
     and is_member(r.household_id)
  returning r.id into rid;
  if rid is not null then
    delete from report_drafts d where d.request_id = rid;
  end if;
end;
$$;

revoke all on function public.revoke_report_consent(uuid) from public;
revoke all on function public.revoke_report_consent(uuid) from anon;
grant execute on function public.revoke_report_consent(uuid) to authenticated;

-- (고르기) 예전에 철회한 신청에 남아 있는 초안까지 지우려면 아래 세 줄의 앞 '-- '를 떼고 실행한다. 되돌릴 수 없다.
-- delete from public.report_drafts d
--  using public.report_requests r
--  where r.id = d.request_id and r.revoked_at is not null;

commit;

-- 확인용: 두 줄이 나오고 anon 칸이 모두 false면 성공
select p.proname,
       has_function_privilege('authenticated', p.oid, 'execute') as authenticated,
       has_function_privilege('anon', p.oid, 'execute') as anon
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('swap_confession_members', 'revoke_report_consent');
