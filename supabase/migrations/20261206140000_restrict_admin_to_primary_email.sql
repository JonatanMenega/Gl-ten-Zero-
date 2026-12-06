-- Restrict all administrator capabilities to the one verified administrator email.
-- The check is performed server-side, so hiding UI links is not the security boundary.
create or replace function private.is_app_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    join public.app_admins a on a.user_id = u.id
    where u.id = (select auth.uid())
      and lower(coalesce(u.email, '')) = 'jonatanmenegatti0@gmail.com'
      and u.email_confirmed_at is not null
  );
$$;
revoke all on function private.is_app_admin() from public, anon;
grant execute on function private.is_app_admin() to authenticated;

create or replace function public.is_app_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select private.is_app_admin();
$$;
revoke all on function public.is_app_admin() from public, anon;
grant execute on function public.is_app_admin() to authenticated;
