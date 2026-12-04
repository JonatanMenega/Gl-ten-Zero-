create or replace function public.nearby_store_ids(
  p_lat double precision,
  p_lng double precision,
  p_radius_m integer default 30000
)
returns table(store_id uuid)
language sql
stable
security definer
set search_path = public, extensions
as $$
  select s.id
  from public.stores s
  where s.location is not null
    and p_lat between -90 and 90
    and p_lng between -180 and 180
    and p_radius_m between 500 and 50000
    and ST_DWithin(
      s.location,
      ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography,
      p_radius_m
    );
$$;

revoke all on function public.nearby_store_ids(double precision, double precision, integer) from public, anon;
grant execute on function public.nearby_store_ids(double precision, double precision, integer) to authenticated;