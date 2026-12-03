-- Keep the privileged membership lookup outside the exposed Data API schema.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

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

-- Authorization is enforced by RLS; the RPCs themselves run with caller privileges.
alter function public.get_moderation_queue() security invoker;
alter function public.moderate_community_product(uuid,text) security invoker;
alter function public.moderate_community_price(uuid,text) security invoker;

drop policy if exists "community_products_admin_read" on public.community_product_submissions;
create policy "community_products_admin_read" on public.community_product_submissions
for select to authenticated using (public.is_app_admin());

drop policy if exists "community_products_admin_update" on public.community_product_submissions;
create policy "community_products_admin_update" on public.community_product_submissions
for update to authenticated
using (public.is_app_admin() and moderation_status = 'pending')
with check (public.is_app_admin() and moderation_status in ('approved','rejected'));

drop policy if exists "community_prices_admin_read" on public.community_price_observations;
create policy "community_prices_admin_read" on public.community_price_observations
for select to authenticated using (public.is_app_admin());

drop policy if exists "community_prices_admin_update" on public.community_price_observations;
create policy "community_prices_admin_update" on public.community_price_observations
for update to authenticated
using (public.is_app_admin() and status = 'pending')
with check (public.is_app_admin() and status in ('verified','rejected'));

grant update on public.community_price_observations to authenticated;
