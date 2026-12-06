-- Restore general admin/moderation permissions, and add a stricter email-only gate for analytics.
create or replace function private.is_app_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.app_admins a
    where a.user_id = (select auth.uid())
  );
$$;
revoke all on function private.is_app_admin() from public, anon;
grant execute on function private.is_app_admin() to authenticated;

create or replace function public.is_app_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select private.is_app_admin();
$$;
revoke all on function public.is_app_admin() from public, anon;
grant execute on function public.is_app_admin() to authenticated;

create or replace function private.is_primary_metrics_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    join public.app_admins a on a.user_id = u.id
    where u.id = (select auth.uid())
      and lower(coalesce(u.email, '')) = 'jonatanmenegatti0@gmail.com'
      and u.email_confirmed_at is not null
  );
$$;
revoke all on function private.is_primary_metrics_admin() from public, anon;
grant execute on function private.is_primary_metrics_admin() to authenticated;

create or replace function public.is_primary_metrics_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select private.is_primary_metrics_admin();
$$;
revoke all on function public.is_primary_metrics_admin() from public, anon;
grant execute on function public.is_primary_metrics_admin() to authenticated;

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
  if not private.is_primary_metrics_admin() then
    raise exception 'Painel de métricas exclusivo do e-mail administrador principal' using errcode = '42501';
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
      from (select date_trunc('day', created_at)::date as event_day, count(*) as total from public.analytics_events
        where created_at >= now() - interval '13 days' group by 1) d
    ), '[]'::jsonb),
    'top_pages', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.page_name, 'name', p.page_name, 'total', p.total) order by p.total desc)
      from (select page_name, count(*) as total from public.analytics_events
        where event_name = 'page_view' and page_name is not null group by page_name order by count(*) desc limit 8) p
    ), '[]'::jsonb),
    'top_products', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'total', p.total) order by p.total desc)
      from (select pr.id, pr.name, count(*) as total from public.analytics_events e
        join public.products pr on e.entity_id = pr.id where e.entity_type = 'product' and e.event_name = 'product_view'
        group by pr.id, pr.name order by count(*) desc limit 8) p
    ), '[]'::jsonb),
    'top_stores', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'total', s.total) order by s.total desc)
      from (select st.id, st.name, count(*) as total from public.analytics_events e
        join public.establishments st on e.entity_id = st.id where e.entity_type = 'store' and e.event_name = 'store_open'
        group by st.id, st.name order by count(*) desc limit 8) s
    ), '[]'::jsonb)
  ) into v_result;
  return v_result;
end;
$$;
revoke all on function public.get_admin_analytics() from public, anon;
grant execute on function public.get_admin_analytics() to authenticated;
