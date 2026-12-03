drop function if exists public.get_moderation_queue();
create function public.get_moderation_queue()
returns table (
  submission_id uuid,
  barcode text,
  product_name text,
  brand text,
  quantity text,
  ingredients_text text,
  allergen_text text,
  gluten_claim text,
  photo_urls text[],
  submitted_at timestamptz,
  product_status text,
  price_id uuid,
  price numeric,
  store_name text,
  store_address text,
  city text,
  state text,
  observed_at timestamptz,
  price_status text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_app_admin() then
    raise exception 'Acesso restrito à equipe de moderação.' using errcode = '42501';
  end if;
  return query
  select cp.id, cp.barcode, cp.product_name, cp.brand, cp.quantity,
         cp.ingredients_text, cp.allergen_text, cp.gluten_claim, cp.photo_urls,
         cp.created_at, cp.moderation_status,
         pr.id, pr.price, pr.store_name, pr.store_address, pr.city, pr.state,
         pr.observed_at, pr.status
  from public.community_product_submissions cp
  left join public.community_price_observations pr
    on pr.submission_id = cp.id and pr.status = 'pending'
  where cp.moderation_status = 'pending' or pr.id is not null
  order by cp.created_at asc;
end;
$$;
revoke all on function public.get_moderation_queue() from public, anon;
grant execute on function public.get_moderation_queue() to authenticated;
