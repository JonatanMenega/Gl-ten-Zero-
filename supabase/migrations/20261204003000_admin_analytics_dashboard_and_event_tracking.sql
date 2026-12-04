-- Administrator-only analytics dashboard and authenticated event collection.
-- The event table remains inaccessible through direct client table access; writes go through a validated RPC.

create or replace function public.track_analytics_event(
  p_event_name text,
  p_page_name text default null,
  p_entity_type text default null,
  p_entity_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if p_event_name not in ('page_view','search','product_view','store_open','product_share','favorite_toggle') then
    raise exception 'Unsupported analytics event' using errcode = '22023';
  end if;
  if p_page_name is not null and length(p_page_name) > 80 then
    raise exception 'Invalid page name' using errcode = '22023';
  end if;
  if p_entity_type is not null and p_entity_type not in ('product','store') then
    raise exception 'Invalid entity type' using errcode = '22023';
  end if;
  insert into public.analytics_events(user_id,event_name,page_name,entity_type,entity_id)
  values (v_user_id,p_event_name,p_page_name,p_entity_type,p_entity_id);
end;
$$;
revoke all on function public.track_analytics_event(text,text,text,uuid) from public, anon;
grant execute on function public.track_analytics_event(text,text,text,uuid) to authenticated;

create or replace function public.get_admin_analytics()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if not private.is_app_admin() then
    raise exception 'Acesso restrito ao administrador' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'total_users', (select count(*) from auth.users),
    'active_users_7d', (select count(distinct user_id) from public.analytics_events where created_at >= now() - interval '7 days'),
    'active_users_30d', (select count(distinct user_id) from public.analytics_events where created_at >= now() - interval '30 days'),
    'total_events', (select count(*) from public.analytics_events),
    'page_views', (select count(*) from public.analytics_events where event_name = 'page_view'),
    'interactions', (select count(*) from public.analytics_events where event_name <> 'page_view'),
    'events_14d', coalesce((
      select jsonb_agg(jsonb_build_object('day', d.event_day, 'total', d.total) order by d.event_day)
      from (
        select date_trunc('day', created_at)::date as event_day, count(*) as total
        from public.analytics_events
        where created_at >= now() - interval '13 days'
        group by 1
      ) d
    ), '[]'::jsonb),
    'top_pages', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.page_name, 'name', p.page_name, 'total', p.total) order by p.total desc)
      from (
        select page_name, count(*) as total
        from public.analytics_events
        where event_name = 'page_view' and page_name is not null
        group by page_name
        order by count(*) desc
        limit 8
      ) p
    ), '[]'::jsonb),
    'top_products', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'total', p.total) order by p.total desc)
      from (
        select pr.id, pr.name, count(*) as total
        from public.analytics_events e
        join public.products pr on e.entity_id = pr.id
        where e.entity_type = 'product' and e.event_name = 'product_view'
        group by pr.id, pr.name
        order by count(*) desc
        limit 8
      ) p
    ), '[]'::jsonb),
    'top_stores', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'total', s.total) order by s.total desc)
      from (
        select st.id, st.name, count(*) as total
        from public.analytics_events e
        join public.establishments st on e.entity_id = st.id
        where e.entity_type = 'store' and e.event_name = 'store_open'
        group by st.id, st.name
        order by count(*) desc
        limit 8
      ) s
    ), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;
revoke all on function public.get_admin_analytics() from public, anon;
grant execute on function public.get_admin_analytics() to authenticated;
