-- Confirmed PWA installations only. No visits, signups, or install-button clicks are counted.
create table if not exists public.app_installations (
  installation_id uuid primary key,
  platform text not null check (platform in ('android','ios','windows','macos','linux','other')),
  source text not null default 'appinstalled_event',
  installed_at timestamptz not null default now()
);

alter table public.app_installations enable row level security;
revoke all on table public.app_installations from public, anon, authenticated;

create or replace function public.register_app_installation(
  p_installation_id uuid,
  p_platform text,
  p_source text default 'appinstalled_event'
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if p_installation_id is null then
    raise exception 'Installation identifier is required' using errcode='22023';
  end if;
  if p_platform not in ('android','ios','windows','macos','linux','other') then
    raise exception 'Invalid platform' using errcode='22023';
  end if;
  if p_source not in ('appinstalled_event','standalone_launch','ios_standalone') then
    raise exception 'Invalid installation source' using errcode='22023';
  end if;

  insert into public.app_installations(installation_id, platform, source)
  values (p_installation_id, p_platform, p_source)
  on conflict (installation_id) do nothing;
end;
$function$;

revoke all on function public.register_app_installation(uuid,text,text) from public;
grant execute on function public.register_app_installation(uuid,text,text) to anon, authenticated;

create or replace function public.get_app_install_metrics(p_days integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_days integer := greatest(1, least(coalesce(p_days,30),90));
  v_result jsonb;
begin
  if not private.is_primary_metrics_admin() then
    raise exception 'Painel exclusivo do administrador principal' using errcode='42501';
  end if;

  select jsonb_build_object(
    'total_installations', (select count(*) from public.app_installations),
    'period_installations', (select count(*) from public.app_installations where installed_at >= now() - make_interval(days => v_days)),
    'platforms', coalesce((
      select jsonb_agg(jsonb_build_object('platform', p.platform, 'total', p.total) order by p.total desc, p.platform)
      from (
        select platform, count(*)::bigint as total
        from public.app_installations
        group by platform
      ) p
    ), '[]'::jsonb),
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object('day', d.day, 'total', d.total) order by d.day)
      from (
        select (installed_at at time zone 'America/Sao_Paulo')::date as day, count(*)::bigint as total
        from public.app_installations
        where installed_at >= now() - make_interval(days => v_days)
        group by 1
      ) d
    ), '[]'::jsonb),
    'recent', coalesce((
      select jsonb_agg(jsonb_build_object(
        'installed_at', r.installed_at,
        'platform', r.platform,
        'source', r.source
      ) order by r.installed_at desc)
      from (
        select installed_at, platform, source
        from public.app_installations
        order by installed_at desc
        limit 50
      ) r
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$function$;

revoke all on function public.get_app_install_metrics(integer) from public, anon;
grant execute on function public.get_app_install_metrics(integer) to authenticated;
