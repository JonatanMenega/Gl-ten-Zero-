-- Prevent the primary administrator from being counted as a PWA installation.
-- Keep this migration in sync with the production Supabase hotfix.
create or replace function public.register_app_installation(
  p_installation_id uuid,
  p_platform text,
  p_source text default 'appinstalled_event'
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if p_installation_id is null then
    raise exception 'Installation identifier is required' using errcode='22023';
  end if;
  if p_platform not in ('android','ios','windows','macos','linux','other') then
    raise exception 'Invalid platform' using errcode='22023';
  end if;
  if p_source not in ('appinstalled_event','standalone_launch','ios_standalone') then
    raise exception 'Invalid installation source' using errcode='22023';
  end if;

  -- Do not count installs initiated or detected while the primary admin is signed in.
  if private.is_primary_metrics_admin() then
    return;
  end if;

  insert into public.app_installations(installation_id, platform, source)
  values (p_installation_id, p_platform, p_source)
  on conflict (installation_id) do nothing;
end;
$function$;

revoke all on function public.register_app_installation(uuid,text,text) from public;
grant execute on function public.register_app_installation(uuid,text,text) to anon, authenticated;
