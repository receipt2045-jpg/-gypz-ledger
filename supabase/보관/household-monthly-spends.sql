-- ⛔ 실행 금지 — 한 번 쓰고 끝난 파일이라 보관만 한다 (2027-01-02).
-- 다시 실행하면 뒤에 고친 내용이 옛것으로 돌아갈 수 있다. 최신은 supabase/schema.sql · security-fix-*.sql · audit-fixes-*.sql

-- 매달 나가는 돈·할부 (2026-12-22) — 앱의 MonthlySpend 목록. 소비 기록 화면에서 정한다.
-- 앱을 올리기 전에 먼저 실행한다. 여러 번 실행해도 괜찮다.
alter table public.households
  add column if not exists monthly_spends jsonb;

-- 새로 만드는 가계부의 변동지출에 '외식'·'교통' (의견 11-28·12-04·12-18). 이미 있는 집은 그대로 둔다.
-- 운영 DB 기본값에는 배달·카페·기타도 빠져 있었다 (2026-12-22 확인) — schema.sql·앱과 같게 맞춘다.
alter table public.households alter column categories set default '{
  "income": ["주수입", "부수입", "투자수익", "기타"],
  "saving": ["주택청약", "예금", "적금", "연금", "목적저금", "기타"],
  "investment": ["주식", "부동산", "코인", "기타"],
  "fixed": ["보험", "통신", "용돈", "주거", "구독", "기타"],
  "variable": ["식비", "외식", "배달", "카페", "교통", "생활용품", "건강", "육아", "꾸밈", "자기계발", "여행", "자동차", "문화생활", "세금", "반려견", "경조사", "기타"]
}'::jsonb;
