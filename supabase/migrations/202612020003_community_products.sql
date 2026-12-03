-- Community submissions: product catalog corrections and local price observations.
create table if not exists public.community_product_submissions (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 barcode text not null,
 product_name text not null check(length(trim(product_name)) between 2 and 180),
 brand text, quantity text, ingredients_text text, allergen_text text,
 gluten_claim text not null default 'unknown' check(gluten_claim in ('label_says_gluten_free','contains_gluten','may_contain','unknown')),
 photo_urls text[] not null default '{}',
 source_product_id text,
 moderation_status text not null default 'pending' check(moderation_status in ('pending','approved','rejected')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists community_submissions_barcode_idx on public.community_product_submissions(barcode);
create index if not exists community_submissions_status_idx on public.community_product_submissions(moderation_status,created_at desc);
alter table public.community_product_submissions enable row level security;
create policy "community_products_public_approved" on public.community_product_submissions for select to anon,authenticated using (moderation_status='approved');
create policy "community_products_owner_read" on public.community_product_submissions for select to authenticated using (auth.uid()=user_id);
create policy "community_products_owner_insert" on public.community_product_submissions for insert to authenticated with check (auth.uid()=user_id and moderation_status='pending');
create policy "community_products_owner_update_pending" on public.community_product_submissions for update to authenticated using (auth.uid()=user_id and moderation_status='pending') with check (auth.uid()=user_id and moderation_status='pending');
grant select,insert,update on public.community_product_submissions to anon,authenticated;

create table if not exists public.community_price_observations (
 id uuid primary key default gen_random_uuid(),
 submission_id uuid not null references public.community_product_submissions(id) on delete cascade,
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 store_name text not null check(length(trim(store_name)) between 2 and 180),
 store_address text,
 city text not null,
 state text not null default 'RS',
 latitude_approx double precision,
 longitude_approx double precision,
 price numeric(12,2) not null check(price>0),
 currency text not null default 'BRL',
 observed_at timestamptz not null default now(),
 receipt_photo_url text,
 status text not null default 'pending' check(status in ('pending','verified','rejected','expired')),
 created_at timestamptz not null default now()
);
create index if not exists community_prices_submission_idx on public.community_price_observations(submission_id,observed_at desc);
create index if not exists community_prices_city_idx on public.community_price_observations(city,state,observed_at desc);
alter table public.community_price_observations enable row level security;
create policy "community_prices_verified_public" on public.community_price_observations for select to anon,authenticated using (status='verified' and observed_at>now()-interval '45 days');
create policy "community_prices_owner_read" on public.community_price_observations for select to authenticated using (auth.uid()=user_id);
create policy "community_prices_owner_insert" on public.community_price_observations for insert to authenticated with check (auth.uid()=user_id and status='pending');
grant select,insert on public.community_price_observations to anon,authenticated;

-- Private bucket for original product/label photos. Public display must use approved records only.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('community-products','community-products',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do nothing;
create policy "community_photo_owner_upload" on storage.objects for insert to authenticated
with check (bucket_id='community-products' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "community_photo_owner_read" on storage.objects for select to authenticated
using (bucket_id='community-products' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "community_photo_owner_delete" on storage.objects for delete to authenticated
using (bucket_id='community-products' and (storage.foldername(name))[1]=auth.uid()::text);

create or replace function public.submit_community_product(
 p_barcode text,p_name text,p_brand text,p_quantity text,p_ingredients text,p_allergens text,
 p_gluten_claim text,p_photo_urls text[],p_store_name text,p_store_address text,p_city text,
 p_state text,p_lat double precision,p_lng double precision,p_price numeric
) returns uuid language plpgsql security invoker set search_path=public as $$
declare v_id uuid;
begin
 if auth.uid() is null then raise exception 'Faça login para contribuir.'; end if;
 if coalesce(trim(p_barcode),'')='' or coalesce(trim(p_name),'')='' then raise exception 'Código de barras e nome são obrigatórios.'; end if;
 if p_gluten_claim not in ('label_says_gluten_free','contains_gluten','may_contain','unknown') then raise exception 'Classificação inválida.'; end if;
 insert into public.community_product_submissions(user_id,barcode,product_name,brand,quantity,ingredients_text,allergen_text,gluten_claim,photo_urls)
 values(auth.uid(),trim(p_barcode),trim(p_name),nullif(trim(p_brand),''),nullif(trim(p_quantity),''),nullif(trim(p_ingredients),''),nullif(trim(p_allergens),''),p_gluten_claim,coalesce(p_photo_urls,'{}'))
 returning id into v_id;
 if p_price is not null then
  if p_price<=0 or coalesce(trim(p_store_name),'')='' or coalesce(trim(p_city),'')='' then raise exception 'Para informar preço, preencha valor, comércio e cidade.'; end if;
  insert into public.community_price_observations(submission_id,user_id,store_name,store_address,city,state,latitude_approx,longitude_approx,price)
  values(v_id,auth.uid(),trim(p_store_name),nullif(trim(p_store_address),''),trim(p_city),coalesce(nullif(trim(p_state),''),'RS'),p_lat,p_lng,p_price);
 end if;
 return v_id;
end $$;
revoke all on function public.submit_community_product(text,text,text,text,text,text,text,text[],text,text,text,text,double precision,double precision,numeric) from public;
grant execute on function public.submit_community_product(text,text,text,text,text,text,text,text[],text,text,text,text,double precision,double precision,numeric) to authenticated;

create or replace function public.get_community_products(p_city text default null,p_state text default 'RS',p_search text default null)
returns table(submission_id uuid,barcode text,product_name text,brand text,quantity text,ingredients_text text,allergen_text text,gluten_claim text,photo_urls text[],store_name text,city text,state text,price numeric,observed_at timestamptz,price_status text)
language sql stable security invoker set search_path=public as $$
 select p.id,p.barcode,p.product_name,p.brand,p.quantity,p.ingredients_text,p.allergen_text,p.gluten_claim,p.photo_urls,
        c.store_name,c.city,c.state,c.price,c.observed_at,c.status
 from public.community_product_submissions p
 left join lateral (select * from public.community_price_observations cp where cp.submission_id=p.id and cp.status='verified' and cp.observed_at>now()-interval '45 days' and (p_city is null or lower(cp.city)=lower(p_city)) and cp.state=p_state order by cp.observed_at desc limit 1)c on true
 where p.moderation_status='approved' and (p_search is null or p.product_name ilike '%'||p_search||'%' or p.barcode=p_search)
 order by c.observed_at desc nulls last,p.product_name limit 100;
$$;
grant execute on function public.get_community_products(text,text,text) to anon,authenticated;
