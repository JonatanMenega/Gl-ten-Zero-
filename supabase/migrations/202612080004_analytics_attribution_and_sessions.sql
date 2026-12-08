alter table public.analytics_events
  add column if not exists source text not null default 'acesso_direto',
  add column if not exists referrer_host text;

create index if not exists analytics_events_created_source_idx
  on public.analytics_events (created_at desc, source);

drop function if exists public.track_analytics_event(text,text,text,uuid);

create function public.track_analytics_event(
  p_event_name text,
  p_page_name text default null,
  p_entity_type text default null,
  p_entity_id uuid default null,
  p_session_id uuid default null,
  p_source text default 'acesso_direto',
  p_referrer_host text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_session_id uuid := coalesce(p_session_id, gen_random_uuid());
  v_source text := coalesce(nullif(left(trim(coalesce(p_source,'')),40),''),'acesso_direto');
  v_referrer text := nullif(left(trim(coalesce(p_referrer_host,'')),120),'');
begin
  if p_event_name not in ('page_view','search','product_view','product_open','product_share','store_open','favorite_toggle','favorite_add','review_submit','offer_submit') then
    raise exception 'Unsupported analytics event' using errcode='22023';
  end if;
  if p_page_name is not null and length(p_page_name)>80 then raise exception 'Invalid page name' using errcode='22023'; end if;
  if p_entity_type is not null and p_entity_type not in ('product','store') then raise exception 'Invalid entity type' using errcode='22023'; end if;
  if v_source !~ '^[a-zA-Z0-9_-]{1,40}$' then raise exception 'Invalid traffic source' using errcode='22023'; end if;
  if v_user_id is not null and private.is_primary_metrics_admin() then return; end if;
  insert into public.analytics_events(user_id,event_name,page_name,entity_type,entity_id,session_id,source,referrer_host)
  values(v_user_id,p_event_name,p_page_name,p_entity_type,p_entity_id,v_session_id,v_source,v_referrer);
end;
$function$;

revoke all on function public.track_analytics_event(text,text,text,uuid,uuid,text,text) from public;
grant execute on function public.track_analytics_event(text,text,text,uuid,uuid,text,text) to anon, authenticated;

create or replace function public.get_app_metrics(p_days integer default 30)
returns jsonb
language plpgsql
security definer
set search_path = 'public', 'private'
as $function$
declare
  v_days integer := greatest(1,least(coalesce(p_days,30),90));
  v_result jsonb;
  v_admin_id uuid;
begin
  if not private.is_primary_metrics_admin() then
    raise exception 'Painel exclusivo do administrador principal' using errcode='42501';
  end if;
  select id into v_admin_id from auth.users where lower(email)='jonatanmenegatti0@gmail.com' limit 1;
  with filtered as (
    select id,user_id,session_id,event_name,page_name,created_at,source,referrer_host
    from public.analytics_events
    where created_at>=now()-make_interval(days=>v_days)
      and (user_id is null or user_id<>v_admin_id)
  ),
  daily as (
    select gs.day_value::date event_day,
      count(f.id) filter(where f.event_name='page_view')::bigint page_views,
      count(distinct coalesce(f.session_id::text,'user:'||f.user_id::text))::bigint visitors,
      count(f.id) filter(where f.event_name='search')::bigint searches,
      count(f.id) filter(where f.event_name in ('product_view','product_open'))::bigint product_views,
      count(f.id) filter(where f.event_name='product_share')::bigint shares
    from generate_series((now() at time zone 'America/Sao_Paulo')::date-(v_days-1),(now() at time zone 'America/Sao_Paulo')::date,interval '1 day') gs(day_value)
    left join filtered f on f.created_at>=(gs.day_value::date::timestamp at time zone 'America/Sao_Paulo')
      and f.created_at<((gs.day_value::date+1)::timestamp at time zone 'America/Sao_Paulo')
    group by gs.day_value
  ),
  pages as (
    select coalesce(page_name,'(não informado)') page_name,count(*)::bigint total
    from filtered where event_name='page_view'
    group by page_name order by total desc,page_name limit 12
  ),
  events as (
    select event_name,count(*)::bigint total from filtered group by event_name order by total desc,event_name
  ),
  source_rows as (
    select coalesce(source,'acesso_direto') source,
      count(*)::bigint total,
      count(distinct session_id)::bigint sessions
    from filtered where event_name='page_view'
    group by coalesce(source,'acesso_direto')
  )
  select jsonb_build_object(
    'period_days',v_days,
    'page_views',coalesce((select count(*) from filtered where event_name='page_view'),0),
    'unique_visitors',coalesce((select count(distinct coalesce(session_id::text,'user:'||user_id::text)) from filtered),0),
    'registered_users',coalesce((select count(distinct user_id) from filtered where user_id is not null),0),
    'sessions',coalesce((select count(distinct session_id) from filtered where session_id is not null and user_id is null),0),
    'searches',coalesce((select count(*) from filtered where event_name='search'),0),
    'product_views',coalesce((select count(*) from filtered where event_name in ('product_view','product_open')),0),
    'shares',coalesce((select count(*) from filtered where event_name='product_share'),0),
    'daily',coalesce((select jsonb_agg(jsonb_build_object('day',event_day,'page_views',page_views,'visitors',visitors,'searches',searches,'product_views',product_views,'shares',shares) order by event_day) from daily),'[]'::jsonb),
    'pages',coalesce((select jsonb_agg(jsonb_build_object('page',page_name,'total',total) order by total desc,page_name) from pages),'[]'::jsonb),
    'events',coalesce((select jsonb_agg(jsonb_build_object('event',event_name,'total',total) order by total desc,event_name) from events),'[]'::jsonb),
    'sources',coalesce((select jsonb_agg(jsonb_build_object('source',source,'total',total,'sessions',sessions) order by total desc,source) from source_rows),'[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$function$;