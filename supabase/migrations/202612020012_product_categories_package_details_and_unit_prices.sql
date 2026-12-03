-- Product catalog metadata, category navigation, and comparable unit pricing.
alter table public.products
  add column if not exists category text,
  add column if not exists package_amount numeric(12,3),
  add column if not exists package_unit text,
  add column if not exists product_description text,
  add column if not exists label_gluten_claim text,
  add column if not exists gluten_reviewed_at timestamptz;

alter table public.price_observations
  add column if not exists price_basis text not null default 'package',
  add column if not exists price_condition text,
  add column if not exists price_per_kg numeric(12,2),
  add column if not exists price_per_liter numeric(12,2);

update public.products
set category = case
  when lower(name) like '%iogurte%' or lower(name) like '%leite%' or lower(name) like '%queijo%' or lower(name) like '%creme%' then 'Laticínios'
  when lower(name) like '%cogumelo%' or lower(name) like '%milho%' or lower(name) like '%ervilha%' or lower(name) like '%conserva%' then 'Enlatados e conservas'
  when lower(name) like '%pão%' or lower(name) like '%pao%' or lower(name) like '%biscoito%' or lower(name) like '%bolacha%' or lower(name) like '%brownie%' then 'Padaria e biscoitos'
  when lower(name) like '%massa%' or lower(name) like '%macarrão%' or lower(name) like '%macarrao%' then 'Massas e grãos'
  when lower(name) like '%frango%' or lower(name) like '%carne%' or lower(name) like '%presunto%' or lower(name) like '%salame%' then 'Carnes e frios'
  when lower(name) like '%suco%' or lower(name) like '%água%' or lower(name) like '%agua%' then 'Bebidas'
  else 'Mercearia'
end
where category is null;

update public.products p
set package_amount = (regexp_match(lower(p.quantity), '([0-9]+([.,][0-9]+)?)\s*(kg|g|litro|litros|l|ml)'))[1]::numeric,
    package_unit = (regexp_match(lower(p.quantity), '([0-9]+([.,][0-9]+)?)\s*(kg|g|litro|litros|l|ml)'))[3]
where p.quantity is not null and p.package_amount is null
  and regexp_match(lower(p.quantity), '([0-9]+([.,][0-9]+)?)\s*(kg|g|litro|litros|l|ml)') is not null;

create index if not exists products_category_name_idx on public.products(category, name);
create index if not exists price_observations_product_observed_idx on public.price_observations(product_id, observed_at desc);
