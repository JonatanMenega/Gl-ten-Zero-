-- Keep the privileged write implementation outside the exposed PostgREST schema.
alter function public.save_product_alert(
  text, text, text, text, text, text, text, numeric, uuid[], integer
) set schema private;

alter function private.save_product_alert(
  text, text, text, text, text, text, text, numeric, uuid[], integer
) set search_path = '';

grant usage on schema private to authenticated;
grant execute on function private.save_product_alert(
  text, text, text, text, text, text, text, numeric, uuid[], integer
) to authenticated;

create or replace function public.save_product_alert(
  p_source_product_id text,
  p_barcode text,
  p_name text,
  p_brand text default null,
  p_quantity text default null,
  p_image_url text default null,
  p_source_url text default null,
  p_target_price numeric default null,
  p_preferred_store_ids uuid[] default '{}',
  p_radius_m integer default 25000
)
returns uuid
language sql
security invoker
set search_path = ''
as $function$
  select private.save_product_alert(
    p_source_product_id, p_barcode, p_name, p_brand, p_quantity,
    p_image_url, p_source_url, p_target_price, p_preferred_store_ids, p_radius_m
  );
$function$;

revoke all on function public.save_product_alert(
  text, text, text, text, text, text, text, numeric, uuid[], integer
) from public, anon;
grant execute on function public.save_product_alert(
  text, text, text, text, text, text, text, numeric, uuid[], integer
) to authenticated;
