-- Security and query-plan hardening after database advisor review.
revoke all on function public.notify_matching_product_alerts() from public, anon, authenticated;
revoke all on function public.save_product_alert(text,text,text,text,text,text,text,numeric,uuid[],integer) from public, anon;
grant execute on function public.save_product_alert(text,text,text,text,text,text,text,numeric,uuid[],integer) to authenticated;

drop policy if exists community_products_public_approved on public.community_product_submissions;
drop policy if exists community_products_owner_read on public.community_product_submissions;
create policy community_products_public_read on public.community_product_submissions
for select to anon using (moderation_status='approved');
create policy community_products_authenticated_read on public.community_product_submissions
for select to authenticated using ((select auth.uid())=user_id or moderation_status='approved');
drop policy if exists community_products_owner_insert on public.community_product_submissions;
create policy community_products_owner_insert on public.community_product_submissions
for insert to authenticated with check ((select auth.uid())=user_id and moderation_status='pending');
drop policy if exists community_products_owner_update_pending on public.community_product_submissions;
create policy community_products_owner_update_pending on public.community_product_submissions
for update to authenticated using ((select auth.uid())=user_id and moderation_status='pending')
with check ((select auth.uid())=user_id and moderation_status='pending');

drop policy if exists community_prices_verified_public on public.community_price_observations;
drop policy if exists community_prices_owner_read on public.community_price_observations;
create policy community_prices_public_read on public.community_price_observations
for select to anon using (status='verified' and observed_at>now()-interval '45 days');
create policy community_prices_authenticated_read on public.community_price_observations
for select to authenticated using ((select auth.uid())=user_id or (status='verified' and observed_at>now()-interval '45 days'));
drop policy if exists community_prices_owner_insert on public.community_price_observations;
create policy community_prices_owner_insert on public.community_price_observations
for insert to authenticated with check ((select auth.uid())=user_id and status='pending');

create index if not exists community_product_submissions_user_idx on public.community_product_submissions(user_id);
create index if not exists community_price_observations_user_idx on public.community_price_observations(user_id);
create index if not exists community_price_observations_submission_status_idx on public.community_price_observations(submission_id,status,observed_at desc);
