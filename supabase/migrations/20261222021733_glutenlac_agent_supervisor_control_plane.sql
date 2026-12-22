create table if not exists public.agent_registry (
  agent_key text primary key check (agent_key in ('maintenance','catalog_discovery','establishment_discovery','supervisor')),
  display_name text not null,
  mission text not null,
  enabled boolean not null default true,
  run_interval_minutes integer not null default 60 check (run_interval_minutes between 5 and 1440),
  last_run_at timestamptz,
  last_status text not null default 'not_started' check (last_status in ('not_started','running','healthy','warning','failed')),
  updated_at timestamptz not null default now()
);
create table if not exists public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  agent_key text not null references public.agent_registry(agent_key),
  status text not null check (status in ('running','completed','partial','failed')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  summary jsonb not null default '{}'::jsonb,
  error_message text
);
create index if not exists agent_runs_agent_started_idx on public.agent_runs(agent_key, started_at desc);
create table if not exists public.agent_alerts (
  id uuid primary key default gen_random_uuid(),
  agent_key text not null references public.agent_registry(agent_key),
  alert_code text not null,
  severity text not null default 'warning' check (severity in ('info','warning','critical')),
  title text not null,
  description text not null,
  status text not null default 'open' check (status in ('open','acknowledged','resolved')),
  occurrences integer not null default 1,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  resolved_at timestamptz,
  unique(agent_key, alert_code)
);
create index if not exists agent_alerts_status_seen_idx on public.agent_alerts(status, last_seen_at desc);
create table if not exists public.agent_learning_notes (
  id uuid primary key default gen_random_uuid(),
  agent_key text not null references public.agent_registry(agent_key),
  source_alert_id uuid references public.agent_alerts(id) on delete set null,
  lesson text not null,
  recommendation text not null,
  status text not null default 'proposed' check (status in ('proposed','accepted','rejected','applied')),
  created_at timestamptz not null default now()
);
alter table public.agent_registry enable row level security;
alter table public.agent_runs enable row level security;
alter table public.agent_alerts enable row level security;
alter table public.agent_learning_notes enable row level security;
revoke all on public.agent_registry, public.agent_runs, public.agent_alerts, public.agent_learning_notes from anon, authenticated;
grant all on public.agent_registry, public.agent_runs, public.agent_alerts, public.agent_learning_notes to service_role;
insert into public.agent_registry(agent_key,display_name,mission,run_interval_minutes) values
 ('maintenance','Agente de manutenção','Verificar disponibilidade, endpoints, erros operacionais e falhas de execução; propor correções seguras.',10),
 ('catalog_discovery','Agente de produtos','Descobrir produtos e preços em fontes públicas, atualizar o catálogo e encaminhar evidências insuficientes para revisão.',360),
 ('establishment_discovery','Agente de estabelecimentos','Descobrir estabelecimentos com informações verificáveis sobre opções sem glúten e sem lactose; manter candidatos para revisão.',360),
 ('supervisor','Agente supervisor','Auditar os agentes, identificar falhas recorrentes, cobrar recuperação e registrar lições e recomendações.',15)
on conflict (agent_key) do update set display_name=excluded.display_name,mission=excluded.mission,run_interval_minutes=excluded.run_interval_minutes,updated_at=now();
create table if not exists private.agent_runtime_config (
  id boolean primary key default true check (id),
  token_hash text not null,
  updated_at timestamptz not null default now()
);
do $$
declare v_token text;
begin
  v_token := encode(gen_random_bytes(32), 'hex');
  insert into private.agent_runtime_config(id, token_hash)
  values (true, encode(extensions.digest(v_token, 'sha256'), 'hex'))
  on conflict (id) do update set token_hash=excluded.token_hash, updated_at=now();
  perform vault.create_secret(v_token, 'glutenlac_agent_supervisor_token', 'Token interno para chamadas agendadas do supervisor GlútenLac');
end $$;
create or replace function public.get_agent_supervisor_report()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_primary_metrics_admin() then
    raise exception 'Painel exclusivo do administrador principal' using errcode='42501';
  end if;
  return jsonb_build_object(
    'agents', coalesce((select jsonb_agg(to_jsonb(a) order by a.agent_key) from public.agent_registry a), '[]'::jsonb),
    'recent_runs', coalesce((select jsonb_agg(to_jsonb(r) order by r.started_at desc) from (select * from public.agent_runs order by started_at desc limit 30) r), '[]'::jsonb),
    'open_alerts', coalesce((select jsonb_agg(to_jsonb(x) order by case x.severity when 'critical' then 1 when 'warning' then 2 else 3 end, x.last_seen_at desc) from public.agent_alerts x where x.status <> 'resolved'), '[]'::jsonb),
    'learning_notes', coalesce((select jsonb_agg(to_jsonb(n) order by n.created_at desc) from (select * from public.agent_learning_notes order by created_at desc limit 30) n), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.get_agent_supervisor_report() from public;
grant execute on function public.get_agent_supervisor_report() to authenticated;
select cron.schedule('glutenlac-agent-supervisor-every-15-minutes','*/15 * * * *',$job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name='gluten_zero_project_url') || '/functions/v1/glutenlac-agent-supervisor',
    headers := jsonb_build_object('Content-Type','application/json','apikey',(select decrypted_secret from vault.decrypted_secrets where name='gluten_zero_anon_key'),'Authorization','Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name='gluten_zero_anon_key'),'x-agent-token',(select decrypted_secret from vault.decrypted_secrets where name='glutenlac_agent_supervisor_token')),
    body := '{}'::jsonb
  );
$job$);