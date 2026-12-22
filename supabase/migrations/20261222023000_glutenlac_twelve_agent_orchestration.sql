alter table public.agent_registry drop constraint if exists agent_registry_agent_key_check;
alter table public.agent_registry add constraint agent_registry_agent_key_check check (agent_key = any (array['orchestrator','supervisor','maintenance','catalog_discovery','establishment_discovery','food_safety','content','support','security','qa','growth','analytics']::text[]));
create table if not exists public.agent_tasks (
 id uuid primary key default gen_random_uuid(), agent_key text not null references public.agent_registry(agent_key),
 task_type text not null, status text not null default 'pending' check (status in ('pending','processing','completed','partial','failed','awaiting_approval','blocked','cancelled')),
 priority smallint not null default 50 check (priority between 1 and 100), payload jsonb not null default '{}'::jsonb,
 result jsonb not null default '{}'::jsonb, idempotency_key text not null unique,
 attempts integer not null default 0 check (attempts >= 0), max_attempts integer not null default 3 check (max_attempts between 1 and 5),
 scheduled_at timestamptz not null default now(), locked_by text, locked_until timestamptz,
 requires_approval boolean not null default false, approved_by uuid, approved_at timestamptz, last_error text,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), finished_at timestamptz
);
create index if not exists agent_tasks_claim_idx on public.agent_tasks(status,scheduled_at,priority desc,created_at);
create index if not exists agent_tasks_agent_created_idx on public.agent_tasks(agent_key,created_at desc);
create table if not exists public.agent_task_events (
 id bigint generated always as identity primary key, task_id uuid not null references public.agent_tasks(id) on delete cascade,
 event_type text not null, detail jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
create index if not exists agent_task_events_task_idx on public.agent_task_events(task_id,created_at desc);
alter table public.agent_tasks enable row level security;
alter table public.agent_task_events enable row level security;
revoke all on public.agent_tasks,public.agent_task_events from anon,authenticated;
grant all on public.agent_tasks,public.agent_task_events to service_role;

create or replace function public.claim_agent_tasks(p_worker_id text,p_limit integer default 8)
returns setof public.agent_tasks language plpgsql security definer set search_path=''
as $$
begin
 update public.agent_tasks set status='failed',finished_at=now(),locked_by=null,locked_until=null,last_error=coalesce(last_error,'Lease expirou e o limite de tentativas foi atingido.')
 where status='processing' and locked_until<now() and attempts>=max_attempts;
 return query
 with picked as (
  select t.id from public.agent_tasks t
  where ((t.status='pending' and t.scheduled_at<=now()) or (t.status='processing' and t.locked_until<now() and t.attempts<t.max_attempts))
   and not t.requires_approval
  order by t.priority desc,t.scheduled_at asc,t.created_at asc
  for update skip locked limit greatest(1,least(coalesce(p_limit,8),20))
 )
 update public.agent_tasks t set status='processing',attempts=t.attempts+1,locked_by=left(coalesce(p_worker_id,'agent-worker'),120),locked_until=now()+interval '4 minutes',updated_at=now()
 from picked where t.id=picked.id returning t.*;
end;
$$;
revoke all on function public.claim_agent_tasks(text,integer) from public,anon,authenticated;
grant execute on function public.claim_agent_tasks(text,integer) to service_role;

create or replace function public.get_agent_security_audit()
returns jsonb language sql stable security definer set search_path=''
as $$
 select jsonb_build_object(
  'checked_at',now(),
  'sensitive_tables',coalesce((select jsonb_agg(jsonb_build_object('table',c.relname,'rls_enabled',c.relrowsecurity,'force_rls',c.relforcerowsecurity) order by c.relname)
   from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
   where n.nspname='public' and c.relkind='r' and c.relname=any(array['profiles','app_admins','products','establishments','agent_registry','agent_runs','agent_alerts','agent_tasks','analytics_events','app_installations'])),'[]'::jsonb),
  'tables_without_rls',coalesce((select jsonb_agg(c.relname order by c.relname) from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
   where n.nspname='public' and c.relkind='r' and c.relname=any(array['profiles','app_admins','products','establishments','agent_registry','agent_runs','agent_alerts','agent_tasks','analytics_events','app_installations']) and not c.relrowsecurity),'[]'::jsonb)
 );
$$;
revoke all on function public.get_agent_security_audit() from public,anon,authenticated;
grant execute on function public.get_agent_security_audit() to service_role;

insert into public.agent_registry(agent_key,display_name,mission,run_interval_minutes,enabled) values
 ('orchestrator','Orquestrador','Distribuir tarefas, controlar prioridades, idempotência, tentativas, prazos e escalonamento.',5,true),
 ('supervisor','Supervisor','Auditar a equipe, cobrar recuperação e registrar recomendações testáveis.',15,true),
 ('maintenance','Manutenção','Monitorar disponibilidade, integrações, erros e saúde operacional.',10,true),
 ('catalog_discovery','Produtos e preços','Auditar sincronização, fontes, preços e qualidade do catálogo.',360,true),
 ('establishment_discovery','Estabelecimentos','Pesquisar e organizar candidatos de estabelecimentos sem publicar dados sem validação.',720,true),
 ('food_safety','Segurança alimentar','Auditar evidências de glúten/lactose e impedir classificações sem comprovação.',60,true),
 ('content','Conteúdo','Verificar conteúdo comunitário, moderação e consistência editorial.',360,true),
 ('support','Atendimento','Auditar o canal de suporte e preparar encaminhamento de demandas.',60,true),
 ('security','Segurança digital','Verificar controles de acesso, RLS e superfícies sensíveis.',30,true),
 ('qa','Testes e qualidade','Executar verificações de disponibilidade e fluxos públicos essenciais.',30,true),
 ('growth','Crescimento','Acompanhar aquisição, compartilhamento e instalações sem contabilizar acessos administrativos.',1440,true),
 ('analytics','Inteligência de dados','Consolidar indicadores de catálogo, estabelecimentos e uso do aplicativo.',360,true)
on conflict(agent_key) do update set display_name=excluded.display_name,mission=excluded.mission,run_interval_minutes=excluded.run_interval_minutes,enabled=true,updated_at=now();

create or replace function public.get_agent_supervisor_report()
returns jsonb language plpgsql stable security definer set search_path=''
as $$
begin
 if not private.is_primary_metrics_admin() then raise exception 'Painel exclusivo do administrador principal' using errcode='42501'; end if;
 return jsonb_build_object(
  'agents',coalesce((select jsonb_agg(to_jsonb(a) order by a.agent_key) from public.agent_registry a),'[]'::jsonb),
  'recent_runs',coalesce((select jsonb_agg(to_jsonb(r) order by r.started_at desc) from (select * from public.agent_runs order by started_at desc limit 40) r),'[]'::jsonb),
  'open_alerts',coalesce((select jsonb_agg(to_jsonb(x) order by case x.severity when 'critical' then 1 when 'warning' then 2 else 3 end,x.last_seen_at desc) from public.agent_alerts x where x.status<>'resolved'),'[]'::jsonb),
  'learning_notes',coalesce((select jsonb_agg(to_jsonb(n) order by n.created_at desc) from (select * from public.agent_learning_notes order by created_at desc limit 30) n),'[]'::jsonb),
  'recent_tasks',coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at desc) from (select id,agent_key,task_type,status,priority,attempts,max_attempts,requires_approval,last_error,created_at,finished_at from public.agent_tasks order by created_at desc limit 40) t),'[]'::jsonb),
  'task_counts',coalesce((select jsonb_object_agg(status,total) from (select status,count(*)::int total from public.agent_tasks group by status) s),'{}'::jsonb)
 );
end;
$$;
revoke all on function public.get_agent_supervisor_report() from public;
grant execute on function public.get_agent_supervisor_report() to authenticated;

do $$
declare v_job bigint;
begin
 select jobid into v_job from cron.job where jobname='glutenlac-agent-orchestrator-every-5-minutes';
 if v_job is not null then perform cron.unschedule(v_job); end if;
 perform cron.schedule('glutenlac-agent-orchestrator-every-5-minutes','*/5 * * * *',$job$
  select net.http_post(
   url := (select decrypted_secret from vault.decrypted_secrets where name='gluten_zero_project_url') || '/functions/v1/glutenlac-agent-orchestrator',
   headers := jsonb_build_object('Content-Type','application/json','apikey',(select decrypted_secret from vault.decrypted_secrets where name='gluten_zero_anon_key'),'Authorization','Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name='gluten_zero_anon_key'),'x-agent-token',(select decrypted_secret from vault.decrypted_secrets where name='glutenlac_agent_supervisor_token')),
   body := '{}'::jsonb
  );
 $job$);
end $$;
