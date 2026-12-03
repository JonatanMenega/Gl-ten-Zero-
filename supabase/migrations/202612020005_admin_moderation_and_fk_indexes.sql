-- Secure, database-enforced moderation for Glúten Zero.
create table if not exists public.app_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.app_admins enable row level security;
revoke all on public.app_admins from anon, authenticated, public;

create or replace function public.is_app_admin()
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
revoke all on function public.is_app_admin() from public, anon;
grant execute on function public.is_app_admin() to authenticated;

create or replace function public.get_moderation_queue()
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
  select
    cp.id, cp.barcode, cp.product_name, cp.brand, cp.quantity,
    cp.ingredients_text, cp.allergen_text, cp.gluten_claim, cp.photo_urls,
    cp.created_at, pr.id, pr.price, pr.store_name, pr.store_address,
    pr.city, pr.state, pr.observed_at, pr.status
  from public.community_product_submissions cp
  left join public.community_price_observations pr
    on pr.submission_id = cp.id and pr.status = 'pending'
  where cp.moderation_status = 'pending' or pr.id is not null
  order by cp.created_at asc;
end;
$$;
revoke all on function public.get_moderation_queue() from public, anon;
grant execute on function public.get_moderation_queue() to authenticated;

create or replace function public.moderate_community_product(
  p_submission_id uuid,
  p_decision text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rows integer;
begin
  if not public.is_app_admin() then
    raise exception 'Acesso restrito à equipe de moderação.' using errcode = '42501';
  end if;
  if p_decision not in ('approved','rejected') then
    raise exception 'Decisão inválida.';
  end if;

  update public.community_product_submissions
  set moderation_status = p_decision, updated_at = now()
  where id = p_submission_id and moderation_status = 'pending';
  get diagnostics v_rows = row_count;

  if v_rows = 0 then
    raise exception 'Produto não encontrado ou já moderado.';
  end if;

  if p_decision = 'rejected' then
    update public.community_price_observations
    set status = 'rejected'
    where submission_id = p_submission_id and status = 'pending';
  end if;
  return true;
end;
$$;
revoke all on function public.moderate_community_product(uuid,text) from public, anon;
grant execute on function public.moderate_community_product(uuid,text) to authenticated;

create or replace function public.moderate_community_price(
  p_price_id uuid,
  p_decision text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rows integer;
begin
  if not public.is_app_admin() then
    raise exception 'Acesso restrito à equipe de moderação.' using errcode = '42501';
  end if;
  if p_decision not in ('verified','rejected') then
    raise exception 'Decisão inválida.';
  end if;

  update public.community_price_observations pr
  set status = p_decision
  where pr.id = p_price_id
    and pr.status = 'pending'
    and exists (
      select 1 from public.community_product_submissions cp
      where cp.id = pr.submission_id and cp.moderation_status = 'approved'
    );
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'Preço não encontrado, produto ainda não aprovado ou preço já moderado.';
  end if;
  return true;
end;
$$;
revoke all on function public.moderate_community_price(uuid,text) from public, anon;
grant execute on function public.moderate_community_price(uuid,text) to authenticated;

drop policy if exists "community_photo_admin_read" on storage.objects;
create policy "community_photo_admin_read" on storage.objects
for select to authenticated
using (bucket_id = 'community-products' and public.is_app_admin());

-- Cover foreign-key access paths reported by the database performance advisor.
create index if not exists offer_submissions_user_id_idx on public.offer_submissions(user_id);
create index if not exists offer_submissions_product_id_idx on public.offer_submissions(product_id);
create index if not exists offer_submissions_store_id_idx on public.offer_submissions(store_id);
create index if not exists price_observations_product_id_idx on public.price_observations(product_id);
create index if not exists price_observations_store_id_idx on public.price_observations(store_id);
create index if not exists price_observations_created_by_idx on public.price_observations(created_by);
create index if not exists user_product_alerts_user_id_idx on public.user_product_alerts(user_id);
create index if not exists user_product_alerts_product_id_idx on public.user_product_alerts(product_id);
create index if not exists user_alert_notifications_user_id_idx on public.user_alert_notifications(user_id);
create index if not exists user_alert_notifications_alert_id_idx on public.user_alert_notifications(alert_id);
create index if not exists user_alert_notifications_price_observation_id_idx on public.user_alert_notifications(price_observation_id);
create index if not exists user_favorites_product_id_idx on public.user_favorites(product_id);
