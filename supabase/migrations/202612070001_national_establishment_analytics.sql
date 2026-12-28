-- National establishment analytics: include both curated establishments and public Google Places results.
-- Event rows store only establishment metadata and a random browser-session UUID; no user identity or precise visitor location is collected.

alter table public.establishment_analytics_events
  alter column establishment_id drop not null,
  add column if not exists external_place_id text,
  add column if not exists address text,
  add column if not exists visitor_session_id uuid;

create index if not exists establishment_analytics_external_place_idx
  on public.establishment_analytics_events (external_place_id, created_at desc);
create index if not exists establishment_analytics_session_idx
  on public.establishment_analytics_events (visitor_session_id, created_at desc);
create index if not exists establishment_analytics_geo_idx
  on public.establishment_analytics_events (state, city, establishment_type, created_at desc);

create or replace function public.track_establishment_interaction(
  p_establishment_id uuid default null,
  p_external_place_id text default null,
  p_event_name text default null,
  p_search_term text default null,
  p_channel text default null,
  p_establishment_name text default null,
  p_establishment_type text default null,
  p_address text default null,
  p_city text default null,
  p_state text default null,
  p_visitor_session_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_establishment public.establishments%rowtype;
  v_name text;
  v_type text;
  v_address text;
  v_city text;
  v_state text;
  v_external_id text := nullif(left(trim(coalesce(p_external_place_id,'')),200),'');
  v_term text := nullif(left(trim(coalesce(p_search_term,'')),120),'');
  v_channel text := nullif(left(trim(coalesce(p_channel,'')),40),'');
  v_user_id uuid := (select auth.uid());
  v_user_agent text := lower(coalesce((nullif(current_setting('request.headers', true),'')::jsonb ->> 'user-agent'), ''));
begin
  -- Exclude activity from the primary administrator and automated crawlers.
  if v_user_id is not null and private.is_primary_metrics_admin() then return; end if;
  if v_user_agent ~* '(gptbot|chatgpt-user|oai-searchbot|openai|claudebot|anthropic-ai|google-extended|googlebot|bingbot|duckduckbot|yandexbot|baiduspider|facebookexternalhit|facebot|twitterbot|linkedinbot|slackbot|discordbot|whatsapp|telegrambot|pinterestbot|ahrefsbot|semrushbot|mj12bot|uptimerobot|pingdom|pagespeed|lighthouse|headlesschrome)' then return; end if;

  if p_event_name not in ('search_result','establishment_click','phone_click','map_click','route_click','favorite_add','favorite_remove') then
    raise exception 'Evento inválido' using errcode='22023';
  end if;
  if p_event_name='search_result' and v_term is null then
    raise exception 'Termo de pesquisa obrigatório' using errcode='22023';
  end if;
  if p_event_name='route_click' and v_channel not in ('google_maps','waze') then
    raise exception 'Canal de rota inválido' using errcode='22023';
  end if;
  if p_establishment_id is not null then
    select * into v_establishment from public.establishments
    where id=p_establishment_id and is_published=true;
    if not found then raise exception 'Estabelecimento não encontrado ou não publicado' using errcode='22023'; end if;
    v_name:=v_establishment.name;
    v_type:=v_establishment.establishment_type;
    v_address:=v_establishment.address;
    v_city:=v_establishment.city;
    v_state:=v_establishment.state;
    v_external_id:=null;
  else
    if v_external_id is null or v_external_id !~ '^[A-Za-z0-9_-]{1,200}$' then
      raise exception 'Identificador público do estabelecimento inválido' using errcode='22023';
    end if;
    v_name:=nullif(left(trim(coalesce(p_establishment_name,'')),180),'');
    v_type:=case when p_establishment_type in ('restaurant','bakery','market','health_store','food_supplier','other') then p_establishment_type else 'other' end;
    v_address:=nullif(left(trim(coalesce(p_address,'')),300),'');
    v_city:=nullif(left(trim(coalesce(p_city,'')),100),'');
    v_state:=upper(left(trim(coalesce(p_state,'')),2));
    if v_name is null or v_city is null or v_state !~ '^[A-Z]{2}$' then
      raise exception 'Nome, cidade e UF são obrigatórios para locais externos' using errcode='22023';
    end if;
  end if;
  insert into public.establishment_analytics_events(
    establishment_id,external_place_id,event_name,search_term,channel,
    establishment_name,establishment_type,address,city,state,visitor_session_id
  ) values (
    p_establishment_id,v_external_id,p_event_name,v_term,v_channel,
    v_name,v_type,v_address,v_city,v_state,p_visitor_session_id
  );
end;
$$;
revoke all on function public.track_establishment_interaction(uuid,text,text,text,text,text,text,text,text,text,uuid) from public;
grant execute on function public.track_establishment_interaction(uuid,text,text,text,text,text,text,text,text,text,uuid) to anon, authenticated;

create or replace function public.get_establishment_metrics(
  p_days integer default 30,
  p_city text default null,
  p_type text default null,
  p_state text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_days integer := greatest(1,least(coalesce(p_days,30),365));
  v_result jsonb;
begin
  if not private.is_primary_metrics_admin() then
    raise exception 'Painel exclusivo do administrador principal' using errcode='42501';
  end if;
  with filtered_events as (
    select e.*,
      coalesce('db:'||e.establishment_id::text,'external:'||e.external_place_id) as establishment_key
    from public.establishment_analytics_events e
    where e.created_at >= now()-make_interval(days=>v_days)
      and (nullif(trim(coalesce(p_city,'')),'') is null or lower(e.city)=lower(trim(p_city)))
      and (nullif(trim(coalesce(p_state,'')),'') is null or upper(e.state)=upper(trim(p_state)))
      and (nullif(trim(coalesce(p_type,'')),'') is null
        or (p_type='specialty' and e.establishment_type in ('bakery','health_store','food_supplier','other'))
        or e.establishment_type=trim(p_type))
  ), grouped as (
    select establishment_key,
      max(establishment_id::text) as linked_id,
      max(external_place_id) as external_place_id,
      max(establishment_name) as name,
      max(address) as address,
      max(city) as city,
      max(state) as state,
      max(establishment_type) as type,
      count(*) filter(where event_name='search_result')::bigint as searches,
      count(*) filter(where event_name='establishment_click')::bigint as opens,
      count(distinct visitor_session_id) filter(where event_name='establishment_click' and visitor_session_id is not null)::bigint as unique_openers,
      count(*) filter(where event_name in ('establishment_click','phone_click','map_click','route_click'))::bigint as clicks,
      count(*) filter(where event_name='phone_click')::bigint as phone_clicks,
      count(*) filter(where event_name='map_click')::bigint as map_clicks,
      count(*) filter(where event_name='route_click')::bigint as route_clicks,
      count(*) filter(where event_name='favorite_add')::bigint as saves,
      count(*) filter(where event_name in ('phone_click','map_click','route_click'))::bigint as exits
    from filtered_events
    group by establishment_key
  ), rows as (
    select *, case when searches=0 then 0 else round(clicks::numeric/searches::numeric*100,2) end as click_rate
    from grouped
  )
  select jsonb_build_object(
    'period_days',v_days,
    'total_establishments',(select count(*) from rows),
    'total_searches',coalesce((select sum(searches) from rows),0),
    'total_opens',coalesce((select sum(opens) from rows),0),
    'unique_openers',coalesce((select sum(unique_openers) from rows),0),
    'total_clicks',coalesce((select sum(clicks) from rows),0),
    'total_exits',coalesce((select sum(exits) from rows),0),
    'champion',(select jsonb_build_object('id',establishment_key,'name',name,'city',city,'state',state,'searches',searches) from rows order by searches desc,opens desc,name limit 1),
    'states',coalesce((select jsonb_agg(state order by state) from (select distinct state from (
      select state from public.establishments where is_published=true
      union select state from public.establishment_analytics_events where created_at>=now()-make_interval(days=>v_days)
    ) all_states where state is not null) s),'[]'::jsonb),
    'cities',coalesce((select jsonb_agg(city order by city) from (select distinct city from rows where city is not null) c),'[]'::jsonb),
    'rows',coalesce((select jsonb_agg(jsonb_build_object(
      'id',establishment_key,'name',name,'address',address,'city',city,'state',state,'type',type,
      'searches',searches,'opens',opens,'unique_openers',unique_openers,'clicks',clicks,
      'phone_clicks',phone_clicks,'map_clicks',map_clicks,'route_clicks',route_clicks,
      'saves',saves,'click_rate',click_rate,'exits',exits
    ) order by searches desc,opens desc,clicks desc,name) from rows),'[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;
revoke all on function public.get_establishment_metrics(integer,text,text,text) from public, anon;
grant execute on function public.get_establishment_metrics(integer,text,text,text) to authenticated;

create or replace function public.get_establishment_metrics_detail(
  p_establishment_key text,
  p_days integer default 30
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_days integer:=greatest(1,least(coalesce(p_days,30),365));
  v_result jsonb;
begin
  if not private.is_primary_metrics_admin() then
    raise exception 'Painel exclusivo do administrador principal' using errcode='42501';
  end if;
  if p_establishment_key is null or length(p_establishment_key)>220 then
    raise exception 'Estabelecimento inválido' using errcode='22023';
  end if;
  with selected_events as (
    select * from public.establishment_analytics_events
    where coalesce('db:'||establishment_id::text,'external:'||external_place_id)=p_establishment_key
      and created_at>=now()-make_interval(days=>v_days)
  ), daily as (
    select gs.day_value::date as event_day,
      count(e.id) filter(where e.event_name='search_result')::bigint searches,
      count(e.id) filter(where e.event_name in ('establishment_click','phone_click','map_click','route_click'))::bigint clicks,
      count(e.id) filter(where e.event_name='establishment_click')::bigint opens,
      count(distinct e.visitor_session_id) filter(where e.event_name='establishment_click' and e.visitor_session_id is not null)::bigint unique_openers,
      count(e.id) filter(where e.event_name='phone_click')::bigint phone,
      count(e.id) filter(where e.event_name='map_click')::bigint map,
      count(e.id) filter(where e.event_name='route_click')::bigint route,
      count(e.id) filter(where e.event_name='favorite_add')::bigint saves
    from generate_series((now() at time zone 'America/Sao_Paulo')::date-(v_days-1),(now() at time zone 'America/Sao_Paulo')::date,interval '1 day') gs(day_value)
    left join selected_events e on e.created_at >= (gs.day_value::date::timestamp at time zone 'America/Sao_Paulo')
      and e.created_at < ((gs.day_value::date+1)::timestamp at time zone 'America/Sao_Paulo')
    group by gs.day_value
  ), terms as (
    select search_term,count(*)::bigint total from selected_events
    where event_name='search_result' and search_term is not null
    group by search_term order by total desc,search_term limit 20
  ), paths as (
    select event_name,count(*)::bigint total from selected_events
    where event_name in ('phone_click','map_click','route_click')
    group by event_name order by total desc,event_name
  )
  select jsonb_build_object(
    'daily',coalesce((select jsonb_agg(jsonb_build_object('day',event_day,'searches',searches,'opens',opens,'unique_openers',unique_openers,'clicks',clicks,'phone',phone,'map',map,'route',route,'saves',saves) order by event_day) from daily),'[]'::jsonb),
    'terms',coalesce((select jsonb_agg(jsonb_build_object('term',search_term,'total',total) order by total desc,search_term) from terms),'[]'::jsonb),
    'preferred_path',coalesce((select case event_name when 'phone_click' then 'Telefone' when 'map_click' then 'Mapa' when 'route_click' then 'Rota' end from paths limit 1),'Sem dados')
  ) into v_result;
  return v_result;
end;
$$;
revoke all on function public.get_establishment_metrics_detail(text,integer) from public, anon;
grant execute on function public.get_establishment_metrics_detail(text,integer) to authenticated;
