-- Bootstrap the first administrator only when this exact email is verified in Supabase Auth.
create table if not exists private.admin_bootstrap_emails (
  email text primary key,
  created_at timestamptz not null default now()
);
revoke all on private.admin_bootstrap_emails from public, anon, authenticated;
insert into private.admin_bootstrap_emails(email)
values ('jonatanmenegatti0@gmail.com')
on conflict (email) do nothing;

create or replace function private.assign_bootstrap_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is not null
     and new.email_confirmed_at is not null
     and exists (
       select 1 from private.admin_bootstrap_emails b
       where lower(b.email) = lower(new.email)
     ) then
    insert into public.app_admins(user_id)
    values (new.id)
    on conflict (user_id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function private.assign_bootstrap_admin() from public, anon, authenticated;

drop trigger if exists assign_bootstrap_admin_on_auth_user on auth.users;
create trigger assign_bootstrap_admin_on_auth_user
after insert or update of email, email_confirmed_at on auth.users
for each row execute function private.assign_bootstrap_admin();

-- Also provision the account if it already exists and its email is verified.
insert into public.app_admins(user_id)
select u.id
from auth.users u
join private.admin_bootstrap_emails b on lower(b.email) = lower(u.email)
where u.email_confirmed_at is not null
on conflict (user_id) do nothing;
