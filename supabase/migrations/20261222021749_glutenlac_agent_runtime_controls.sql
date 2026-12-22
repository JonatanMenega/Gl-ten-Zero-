create or replace function public.verify_agent_runtime_token(p_token text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(p_token is not null and p_token <> '' and exists (
    select 1 from private.agent_runtime_config c
    where c.id = true and c.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
  ), false);
$$;
revoke all on function public.verify_agent_runtime_token(text) from public, anon, authenticated;
grant execute on function public.verify_agent_runtime_token(text) to service_role;