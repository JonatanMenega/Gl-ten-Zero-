-- Public catalog access is required by the no-login shared-product landing page.
-- Product rows contain catalog facts and source references, not account/profile data.
grant select on table public.products to anon;

drop policy if exists products_read_public on public.products;
create policy products_read_public
  on public.products
  for select
  to anon
  using (true);

-- Remove the exact duplicate index reported by the Supabase database linter.
-- Keep price_observations_product_date_idx as the canonical index.
drop index if exists public.price_observations_product_observed_idx;
