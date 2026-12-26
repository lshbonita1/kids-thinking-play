-- 기록 옮기기 코드 (설정 > 💾 기록 옮기기 > 코드 · QR로 옮기기)
-- 로그인이 없어 기록이 기기에만 있으므로, 보호자가 '코드 만들기'를 누른 때에만 기록을 잠시 맡아 둠.
-- 다른 기기에서 6자리 코드를 넣거나 QR을 찍어 받아 가면 바로 지우고, 안 받아 가도 24시간이 지나면 지움.
-- 서버(api/transfer.js)만 service_role 키로 쓰고 읽어요.
create table if not exists ssuk_transfer (
  code text primary key,                      -- 6자리 숫자
  data text not null,                         -- 기기의 기록(localStorage 내용, JSON 글자)
  ip_address text,                            -- 코드 남발 막기용
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists ssuk_transfer_expires_idx on ssuk_transfer (expires_at);

-- 틀린 코드를 넣은 기록 (코드 맞히기 막기: 같은 IP에서 1시간에 10번까지). 하루 지나면 지움
create table if not exists ssuk_transfer_misses (
  id bigint generated always as identity primary key,
  ip_address text,
  created_at timestamptz not null default now()
);
create index if not exists ssuk_transfer_misses_ip_idx on ssuk_transfer_misses (ip_address, created_at desc);

alter table ssuk_transfer enable row level security;
alter table ssuk_transfer_misses enable row level security;

notify pgrst, 'reload schema';
