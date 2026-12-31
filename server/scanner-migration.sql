create table if not exists stock_private.scanner_sessions (
  id uuid primary key,
  tenant_id uuid not null,
  user_id uuid not null,
  token_hash text not null unique check (length(token_hash)=64),
  expires_at timestamptz not null default (now()+interval '20 minutes'),
  connected_at timestamptz,
  event_id uuid,
  pending_code text check (pending_code is null or char_length(pending_code) between 1 and 64),
  unique (tenant_id,user_id),
  foreign key (tenant_id,user_id) references stock_private.members(tenant_id,user_id) on delete cascade
);
alter table stock_private.scanner_sessions enable row level security;
revoke all on stock_private.scanner_sessions from public, anon, authenticated;
grant select,insert,update,delete on stock_private.scanner_sessions to stock_digital_app;
create policy scanner_server_only on stock_private.scanner_sessions for all to stock_digital_app using (true) with check (true);
