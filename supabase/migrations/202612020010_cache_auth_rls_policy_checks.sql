-- Cache auth and admin function results once per statement in RLS policies.
drop policy if exists community_prices_authenticated_read on public.community_price_observations;
create policy community_prices_authenticated_read
on public.community_price_observations
for select to authenticated
using (
  (select public.is_app_admin())
  or (select auth.uid()) = user_id
  or (status = 'verified' and observed_at > now() - interval '45 days')
);

drop policy if exists community_products_authenticated_read on public.community_product_submissions;
create policy community_products_authenticated_read
on public.community_product_submissions
for select to authenticated
using (
  (select public.is_app_admin())
  or (select auth.uid()) = user_id
  or moderation_status = 'approved'
);

drop policy if exists community_products_admin_update on public.community_product_submissions;
create policy community_products_admin_update
on public.community_product_submissions
for update to authenticated
using (
  ((select public.is_app_admin()) and moderation_status = 'pending')
  or ((select auth.uid()) = user_id and moderation_status = 'pending')
)
with check (
  ((select public.is_app_admin()) and moderation_status in ('approved', 'rejected'))
  or ((select auth.uid()) = user_id and moderation_status = 'pending')
);
