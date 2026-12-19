create table if not exists speaksure_attempts (
  id uuid primary key,
  created_at timestamptz not null,
  payload jsonb not null
);
create index if not exists speaksure_attempts_recent on speaksure_attempts (created_at desc, id desc);
