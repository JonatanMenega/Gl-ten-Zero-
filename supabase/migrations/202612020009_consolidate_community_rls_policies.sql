-- Consolidate permissive community policies without changing who can read or update rows.
drop policy if exists community_prices_admin_read on public.community_price_observations;
drop policy if exists community_prices_authenticated_read on public.community_price_observations;
create policy community_prices_authenticated_read
on public.community_price_observations
for select to authenticated
using (
  public.is_app_admin()
  or auth.uid() = user_id
  or (status = 'verified' and observed_at > now() - interval '45 days')
);

drop policy if exists community_products_admin_read on public.community_product_submissions;
drop policy if exists community_products_authenticated_read on public.community_product_submissions;
create policy community_products_authenticated_read
on public.community_product_submissions
for select to authenticated
using (
  public.is_app_admin()
  or auth.uid() = user_id
  or moderation_status = 'approved'
);

drop policy if exists community_products_admin_update on public.community_product_submissions;
drop policy if exists community_products_owner_update_pending on public.community_product_submissions;
create policy community_products_admin_update
on public.community_product_submissions
for update to authenticated
using (
  (public.is_app_admin() and moderation_status = 'pending')
  or (auth.uid() = user_id and moderation_status = 'pending')
)
with check (
  (public.is_app_admin() and moderation_status in ('approved', 'rejected'))
  or (auth.uid() = user_id and moderation_status = 'pending')
);
