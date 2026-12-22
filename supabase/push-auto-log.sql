-- 결제 자동 기록 알림 스위치 (2026-12-23) — 설정 > 알림에서 끌 수 있다. 여러 번 실행해도 괜찮다.
alter table public.notification_prefs
  add column if not exists auto_log_on boolean not null default true;
