-- Apply the same primary-admin restriction to the period-based analytics RPC overload.
create or replace function public.get_admin_analytics(p_days integer default 30)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare result jsonb;
begin
 if not private.is_primary_metrics_admin() then
   raise exception 'Painel de métricas exclusivo do e-mail administrador principal' using errcode = '42501';
 end if;
 p_days := greatest(1,least(coalesce(p_days,30),365));
 select jsonb_build_object(
 'period_days',p_days,
 'total_users',(select count(*) from auth.users),
 'new_users_period',(select count(*) from auth.users where created_at>=now()-make_interval(days=>p_days)),
 'active_users_period',(select count(distinct coalesce(user_id::text,'session:'||session_id::text)) from public.analytics_events where created_at>=now()-make_interval(days=>p_days)),
 'total_events_period',(select count(*) from public.analytics_events where created_at>=now()-make_interval(days=>p_days)),
 'page_views_period',(select count(*) from public.analytics_events where event_name='page_view' and created_at>=now()-make_interval(days=>p_days)),
 'searches_period',(select count(*) from public.analytics_events where event_name='search' and created_at>=now()-make_interval(days=>p_days)),
 'daily_activity',coalesce((select jsonb_agg(jsonb_build_object('day',d.day_date,'events',d.events,'users',d.users) order by d.day_date) from (
   select date_trunc('day',created_at)::date as day_date,count(*) as events,
   count(distinct coalesce(user_id::text,'session:'||session_id::text)) as users
   from public.analytics_events where created_at>=now()-make_interval(days=>p_days) group by 1
 ) d),'[]'::jsonb),
 'top_products',coalesce((select jsonb_agg(jsonb_build_object('id',t.entity_id,'name',p.name,'brand',p.brand,'interactions',t.total) order by t.total desc)
 from (select entity_id,count(*) as total from public.analytics_events
 where entity_type='product' and event_name in ('product_open','product_share','favorite_add')
 and created_at>=now()-make_interval(days=>p_days) group by entity_id order by total desc limit 10)t
 join public.products p on p.id=t.entity_id),'[]'::jsonb),
 'top_stores',coalesce((select jsonb_agg(jsonb_build_object('id',t.entity_id,'name',t.name,'interactions',t.total) order by t.total desc)
 from (
   select entity_id,name,sum(total)::bigint as total from (
    select e.entity_id,s.name,count(*) as total from public.analytics_events e join public.stores s on s.id=e.entity_id
    where e.entity_type='store' and e.event_name='store_open' and e.created_at>=now()-make_interval(days=>p_days) group by e.entity_id,s.name
    union all
    select e.entity_id,x.name,count(*) as total from public.analytics_events e join public.establishments x on x.id=e.entity_id
    where e.entity_type='store' and e.event_name='store_open' and e.created_at>=now()-make_interval(days=>p_days) group by e.entity_id,x.name
   ) u group by entity_id,name order by total desc limit 10
 )t),'[]'::jsonb),
 'event_breakdown',coalesce((select jsonb_agg(jsonb_build_object('event',e.event_name,'total',e.total) order by e.total desc)
 from (select event_name,count(*) as total from public.analytics_events
 where created_at>=now()-make_interval(days=>p_days) group by event_name)e),'[]'::jsonb)
 ) into result;
 return result;
end; $$;
revoke all on function public.get_admin_analytics(integer) from public, anon;
grant execute on function public.get_admin_analytics(integer) to authenticated;
