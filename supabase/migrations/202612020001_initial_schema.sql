-- Glúten Zero: regional catalogue + private user data.
-- User coordinates are never persisted at full precision. The browser sends a live point only to the nearby-search RPC.
create extension if not exists postgis with schema extensions;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  latitude_approx double precision,
  longitude_approx double precision,
  location_accuracy_m integer,
  location_consent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profile_latitude_valid check (latitude_approx is null or latitude_approx between -90 and 90),
  constraint profile_longitude_valid check (longitude_approx is null or longitude_approx between -180 and 180)
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  source_product_id text not null,
  barcode text,
  name text not null,
  brand text,
  quantity text,
  image_url text,
  ingredients text,
  allergens text,
  traces text,
  gluten_evidence text not null default 'unknown'
    check (gluten_evidence in ('unknown','label_claim_found','manufacturer_confirmed','needs_review')),
  source_url text,
  source_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(source, source_product_id)
);

create table if not exists public.stores (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  chain text,
  address text,
  city text not null,
  state text not null,
  country_code text not null default 'BR',
  location extensions.geography(point,4326),
  source text not null default 'community',
  source_url text,
  created_at timestamptz not null default now()
);

create index if not exists stores_location_gix on public.stores using gist(location);
create index if not exists stores_city_state_idx on public.stores(city,state);

create table if not exists public.price_observations (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  store_id uuid references public.stores(id) on delete set null,
  price numeric(12,2) not null check(price > 0),
  currency text not null default 'BRL',
  observed_at timestamptz not null,
  source text not null,
  source_url text,
  proof_url text,
  verification_status text not null default 'unverified'
    check(verification_status in ('unverified','source_verified','receipt_verified','retailer_confirmed')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists price_observations_product_date_idx on public.price_observations(product_id, observed_at desc);
create index if not exists price_observations_store_date_idx on public.price_observations(store_id, observed_at desc);

create table if not exists public.user_favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_id, product_id)
);

create table if not exists public.offer_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  store_id uuid references public.stores(id) on delete set null,
  submitted_price numeric(12,2) not null check(submitted_price > 0),
  proof_url text,
  status text not null default 'pending' check(status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.stores enable row level security;
alter table public.price_observations enable row level security;
alter table public.user_favorites enable row level security;
alter table public.offer_submissions enable row level security;

create policy "profiles_select_own" on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "profiles_insert_own" on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
create policy "profiles_update_own" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- The shared catalogue is available only to signed-in users. Personal data remains isolated by owner policies below.
create policy "products_read_authenticated" on public.products for select to authenticated using (true);
create policy "stores_read_own_region" on public.stores for select to authenticated
using (
  exists (
    select 1 from public.profiles profile
    where profile.id = (select auth.uid())
      and profile.latitude_approx is not null
      and profile.longitude_approx is not null
      and public.stores.location is not null
      and extensions.st_dwithin(
        public.stores.location,
        extensions.st_setsrid(extensions.st_makepoint(profile.longitude_approx, profile.latitude_approx),4326)::extensions.geography,
        75000
      )
  )
);
create policy "prices_read_own_region" on public.price_observations for select to authenticated
using (
  exists (
    select 1
    from public.stores store
    join public.profiles profile on profile.id = (select auth.uid())
    where store.id = public.price_observations.store_id
      and profile.latitude_approx is not null
      and profile.longitude_approx is not null
      and store.location is not null
      and extensions.st_dwithin(
        store.location,
        extensions.st_setsrid(extensions.st_makepoint(profile.longitude_approx, profile.latitude_approx),4326)::extensions.geography,
        75000
      )
  )
);

create policy "favorites_read_own" on public.user_favorites for select to authenticated using ((select auth.uid()) = user_id);
create policy "favorites_insert_own" on public.user_favorites for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "favorites_delete_own" on public.user_favorites for delete to authenticated using ((select auth.uid()) = user_id);

create policy "submissions_read_own" on public.offer_submissions for select to authenticated using ((select auth.uid()) = user_id);
create policy "submissions_insert_own" on public.offer_submissions for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "submissions_update_own_pending" on public.offer_submissions for update to authenticated using ((select auth.uid()) = user_id and status = 'pending') with check ((select auth.uid()) = user_id and status = 'pending');

grant select on public.products, public.stores, public.price_observations to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, delete on public.user_favorites to authenticated;
grant select, insert, update on public.offer_submissions to authenticated;

create or replace function public.get_nearby_prices(
  p_latitude double precision,
  p_longitude double precision,
  p_radius_m integer default 10000,
  p_days integer default 30
)
returns table (
  product_id uuid,
  product_name text,
  brand text,
  barcode text,
  gluten_evidence text,
  store_id uuid,
  store_name text,
  city text,
  state text,
  distance_m double precision,
  price numeric,
  currency text,
  observed_at timestamptz,
  source text,
  source_url text,
  verification_status text
)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  select p.id, p.name, p.brand, p.barcode, p.gluten_evidence,
         s.id, s.name, s.city, s.state,
         extensions.st_distance(s.location, extensions.st_setsrid(extensions.st_makepoint(p_longitude,p_latitude),4326)::extensions.geography),
         po.price, po.currency, po.observed_at, po.source, po.source_url, po.verification_status
  from public.price_observations po
  join public.products p on p.id = po.product_id
  join public.stores s on s.id = po.store_id
  where auth.uid() is not null
    and s.location is not null
    and p_radius_m between 500 and 50000
    and p_days between 1 and 180
    and po.observed_at >= now() - make_interval(days => p_days)
    and extensions.st_dwithin(
      s.location,
      extensions.st_setsrid(extensions.st_makepoint(p_longitude,p_latitude),4326)::extensions.geography,
      p_radius_m
    )
  order by po.observed_at desc
  limit 500;
$$;

revoke all on function public.get_nearby_prices(double precision,double precision,integer,integer) from public, anon;
grant execute on function public.get_nearby_prices(double precision,double precision,integer,integer) to authenticated;
