drop function if exists public.nearby_store_ids(double precision, double precision, integer, text, text);

create function public.nearby_store_ids(
  p_lat double precision,
  p_lng double precision,
  p_radius_m integer default 30000,
  p_city text default null,
  p_state text default null,
  p_neighborhood text default null
)
returns table(store_id uuid)
language sql
stable
security definer
set search_path = public, extensions
as $$
  select s.id
  from public.stores s
  where (
    (
      p_lat between -90 and 90
      and p_lng between -180 and 180
      and p_radius_m between 500 and 50000
      and s.location is not null
      and ST_DWithin(
        s.location,
        ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography,
        p_radius_m
      )
    )
    or
    (
      p_city is not null
      and p_state is not null
      and lower(trim(s.city)) = lower(trim(p_city))
      and upper(trim(s.state)) = upper(trim(p_state))
    )
  )
  order by
    case
      when p_neighborhood is not null
        and lower(coalesce(to_jsonb(s)->>'neighborhood', to_jsonb(s)->>'district', '')) = lower(trim(p_neighborhood))
      then 0 else 1
    end,
    s.name;
$$;

revoke all on function public.nearby_store_ids(double precision, double precision, integer, text, text, text) from public, anon;
grant execute on function public.nearby_store_ids(double precision, double precision, integer, text, text, text) to authenticated;
