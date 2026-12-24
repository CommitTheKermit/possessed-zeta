-- Claude 를 부른 기록(server/ledger.ts 의 Call). 대화 본문은 남기지 않는다
create table public.calls (
  id bigint generated always as identity primary key,
  at timestamptz not null,
  job text not null,
  model text not null,
  input integer not null,
  output integer not null,
  ms integer not null,
  usd double precision not null,
  result text not null
);
create index on public.calls (at);

-- 정책을 하나도 두지 않아, 공개 키로는 읽거나 쓸 수 없다. 함수는 DB 주인으로 접속한다
alter table public.calls enable row level security;
