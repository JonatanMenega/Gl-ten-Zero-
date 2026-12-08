create or replace function public.confirm_product_information(p_product_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_user_id uuid := auth.uid(); v_inserted integer;
begin
 if v_user_id is null then raise exception 'Entre na sua conta para confirmar um produto.'; end if;
 if p_product_id is null or not exists(select 1 from public.products where id=p_product_id) then raise exception 'Produto não encontrado.'; end if;
 insert into public.points_ledger(user_id,action,reference_id,points,description) values(v_user_id,'product_confirmed',p_product_id,15,'Confirmou as informações do produto') on conflict(user_id,action,reference_id) do nothing;
 get diagnostics v_inserted=row_count; return case when v_inserted=1 then 15 else 0 end;
end; $$;
revoke all on function public.confirm_product_information(uuid) from public,anon;
grant execute on function public.confirm_product_information(uuid) to authenticated;