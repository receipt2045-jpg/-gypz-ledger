-- 새해 목표(/year-goal)를 저장할 칸. (2026-12-24)
--
-- 부부가 같이 보는 값이라 가구(households)에 둔다. 연도별로 월·분류 합계와 목표만 넣는다.
-- 결제 한 건씩의 내역이나 가게 이름은 넣지 않는다.
--
-- 배포 전에 먼저 실행할 것. 칸이 없는 DB에 보내면 이름·목표 저장까지 같이 실패한다.

alter table public.households add column if not exists year_goals jsonb;

-- 확인용 — year_goals 한 줄이 나오면 성공
select column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'households' and column_name = 'year_goals';
