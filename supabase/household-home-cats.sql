-- 홈 '이번 달 변동지출'에 띄울 종류 (2026-12-21 홈 대시보드 개편)
-- 설정 > 홈에 보여줄 변동지출에서 고른 카테고리 이름들. 비어 있으면(null) 예산 큰 5개를 보여 준다.
-- 여러 번 실행해도 괜찮다.
alter table public.households
  add column if not exists home_cats jsonb;
