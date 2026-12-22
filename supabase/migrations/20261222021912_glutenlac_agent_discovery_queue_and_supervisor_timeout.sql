create table if not exists public.agent_discovery_candidates (
  candidate_key text primary key,
  candidate_type text not null check (candidate_type in ('establishment','product')),
  name text not null,
  brand text,
  category text,
  address text,
  city text,
  state text,
  latitude double precision,
  longitude double precision,
  evidence jsonb not null default '{}'::jsonb,
  source text not null,
  source_url text,
  raw_data jsonb not null default '{}'::jsonb,
  status text not null default 'pending_review' check (status in ('pending_review','approved','rejected','imported')),
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index if not exists agent_discovery_candidates_status_idx on public.agent_discovery_candidates(status, candidate_type, last_seen_at desc);
alter table public.agent_discovery_candidates enable row level security;
revoke all on public.agent_discovery_candidates from anon, authenticated;
grant all on public.agent_discovery_candidates to service_role;
select cron.schedule('glutenlac-agent-supervisor-every-15-minutes','*/15 * * * *',$job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name='gluten_zero_project_url') || '/functions/v1/glutenlac-agent-supervisor',
    headers := jsonb_build_object('Content-Type','application/json','apikey',(select decrypted_secret from vault.decrypted_secrets where name='gluten_zero_anon_key'),'Authorization','Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name='gluten_zero_anon_key'),'x-agent-token',(select decrypted_secret from vault.decrypted_secrets where name='glutenlac_agent_supervisor_token')),
    body := '{}'::jsonb, timeout_milliseconds := 30000
  );
$job$);