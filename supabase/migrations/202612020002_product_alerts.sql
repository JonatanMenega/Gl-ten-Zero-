-- Personal product watchlists and regional promotion alerts.
create table if not exists public.user_product_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  target_price numeric(12,2) check (target_price is null or target_price > 0),
  preferred_store_ids uuid[] not null default '{}',
  radius_m integer not null default 25000 check (radius_m between 500 and 50000),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, product_id)
);
create index if not exists user_product_alerts_user_active_idx on public.user_product_alerts(user_id,is_active);

create table if not exists public.user_alert_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  alert_id uuid not null references public.user_product_alerts(id) on delete cascade,
  price_observation_id uuid not null references public.price_observations(id) on delete cascade,
  message text not null,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique(alert_id, price_observation_id)
);
create index if not exists user_alert_notifications_user_date_idx on public.user_alert_notifications(user_id,created_at desc);

alter table public.user_product_alerts enable row level security;
alter table public.user_alert_notifications enable row level security;
create policy "alerts_read_own" on public.user_product_alerts for select to authenticated using ((select auth.uid())=user_id);
create policy "alerts_insert_own" on public.user_product_alerts for insert to authenticated with check ((select auth.uid())=user_id);
create policy "alerts_update_own" on public.user_product_alerts for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy "alerts_delete_own" on public.user_product_alerts for delete to authenticated using ((select auth.uid())=user_id);
create policy "notifications_read_own" on public.user_alert_notifications for select to authenticated using ((select auth.uid())=user_id);
create policy "notifications_update_own" on public.user_alert_notifications for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
grant select,insert,update,delete on public.user_product_alerts to authenticated;
grant select,update on public.user_alert_notifications to authenticated;

-- Save a catalog item and its personal alert in one authenticated operation.
create or replace function public.save_product_alert(
  p_source_product_id text,
  p_barcode text,
  p_name text,
  p_brand text default null,
  p_quantity text default null,
  p_image_url text default null,
  p_source_url text default null,
  p_target_price numeric default null,
  p_preferred_store_ids uuid[] default '{}',
  p_radius_m integer default 25000
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare v_user uuid := auth.uid(); v_product uuid; v_alert uuid;
begin
  if v_user is null then raise exception 'Autenticação necessária.'; end if;
  if coalesce(trim(p_name),'')='' or coalesce(trim(p_source_product_id),'')='' then raise exception 'Produto inválido.'; end if;
  if p_target_price is not null and p_target_price <= 0 then raise exception 'Preço-alvo inválido.'; end if;
  if p_radius_m < 500 or p_radius_m > 50000 then raise exception 'Raio inválido.'; end if;
  insert into public.products(source,source_product_id,barcode,name,brand,quantity,image_url,source_url)
  values('openfoodfacts',p_source_product_id,p_barcode,p_name,p_brand,p_quantity,p_image_url,p_source_url)
  on conflict(source,source_product_id) do update set
    barcode=excluded.barcode,name=excluded.name,brand=excluded.brand,quantity=excluded.quantity,
    image_url=excluded.image_url,source_url=excluded.source_url,updated_at=now()
  returning id into v_product;
  insert into public.user_product_alerts(user_id,product_id,target_price,preferred_store_ids,radius_m,is_active)
  values(v_user,v_product,p_target_price,coalesce(p_preferred_store_ids,'{}'),p_radius_m,true)
  on conflict(user_id,product_id) do update set
    target_price=excluded.target_price,preferred_store_ids=excluded.preferred_store_ids,
    radius_m=excluded.radius_m,is_active=true,updated_at=now()
  returning id into v_alert;
  return v_alert;
end;
$$;
revoke all on function public.save_product_alert(text,text,text,text,text,text,text,numeric,uuid[],integer) from public;
grant execute on function public.save_product_alert(text,text,text,text,text,text,text,numeric,uuid[],integer) to authenticated;

-- A new price observation creates a private in-app alert when it matches the user's
-- product, price ceiling, chosen store (if any), and saved geographic radius.
create or replace function public.notify_matching_product_alerts()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare v_product_name text;
begin
  select name into v_product_name from public.products where id=new.product_id;
  insert into public.user_alert_notifications(user_id,alert_id,price_observation_id,message)
  select a.user_id,a.id,new.id,
    'Preço observado para '||v_product_name||': R$ '||to_char(new.price,'FM999999990D00')||'. Confira a loja e a data antes de comprar.'
  from public.user_product_alerts a
  join public.profiles profile on profile.id=a.user_id
  left join public.stores store on store.id=new.store_id
  where a.product_id=new.product_id and a.is_active
    and (a.target_price is null or new.price <= a.target_price)
    and (cardinality(a.preferred_store_ids)=0 or new.store_id=any(a.preferred_store_ids))
    and (store.id is null or store.location is null or (
      profile.latitude_approx is not null and profile.longitude_approx is not null
      and extensions.st_dwithin(store.location,
        extensions.st_setsrid(extensions.st_makepoint(profile.longitude_approx,profile.latitude_approx),4326)::extensions.geography,
        a.radius_m)))
    and new.observed_at >= now()-interval '30 days'
  on conflict(alert_id,price_observation_id) do nothing;
  return new;
end;
$$;
drop trigger if exists price_observation_alert_trigger on public.price_observations;
create trigger price_observation_alert_trigger after insert on public.price_observations
for each row execute function public.notify_matching_product_alerts();

create or replace function public.get_my_product_alerts()
returns table(alert_id uuid,product_id uuid,product_name text,brand text,barcode text,target_price numeric,
  preferred_store_ids uuid[],radius_m integer,is_active boolean,created_at timestamptz)
language sql stable security invoker set search_path=public
as $$
 select a.id,p.id,p.name,p.brand,p.barcode,a.target_price,a.preferred_store_ids,a.radius_m,a.is_active,a.created_at
 from public.user_product_alerts a join public.products p on p.id=a.product_id
 where a.user_id=auth.uid() order by a.created_at desc;
$$;
grant execute on function public.get_my_product_alerts() to authenticated;

create or replace function public.get_my_alert_notifications()
returns table(id uuid,alert_id uuid,message text,created_at timestamptz,read_at timestamptz,
  product_name text,price numeric,store_name text,city text,source text,source_url text,observed_at timestamptz)
language sql stable security invoker set search_path=public
as $$
 select n.id,n.alert_id,n.message,n.created_at,n.read_at,p.name,po.price,s.name,s.city,po.source,po.source_url,po.observed_at
 from public.user_alert_notifications n
 join public.user_product_alerts a on a.id=n.alert_id
 join public.price_observations po on po.id=n.price_observation_id
 join public.products p on p.id=po.product_id
 left join public.stores s on s.id=po.store_id
 where n.user_id=auth.uid() order by n.created_at desc limit 100;
$$;
grant execute on function public.get_my_alert_notifications() to authenticated;
