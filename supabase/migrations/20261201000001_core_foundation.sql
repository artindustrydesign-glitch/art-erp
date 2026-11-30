-- Core foundation: schemas, roles, profiles, has_role(), audit log.

create schema if not exists core;
create schema if not exists sales;
create schema if not exists planning;

grant usage on schema core, sales, planning to authenticated;

create type core.app_role as enum (
  'sales_export', 'sales_domestic', 'sales_manager', 'planner',
  'production', 'bom_admin', 'executive', 'admin'
);

create table core.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  roles core.app_role[] not null default '{}',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- True when the caller has an active profile holding role r (or admin).
create function core.has_role(r core.app_role) returns boolean
  language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from core.profiles p
    where p.id = auth.uid() and p.active and (r = any (p.roles) or 'admin' = any (p.roles))
  )
$$;
revoke all on function core.has_role(core.app_role) from public;
grant execute on function core.has_role(core.app_role) to authenticated;

alter table core.profiles enable row level security;
create policy profiles_select on core.profiles for select to authenticated
  using (id = auth.uid() or core.has_role('admin'));
create policy profiles_admin_write on core.profiles for all to authenticated
  using (core.has_role('admin')) with check (core.has_role('admin'));
grant select, insert, update, delete on core.profiles to authenticated;

create table core.audit_log (
  id bigserial primary key,
  table_name text not null,
  row_pk text not null,
  action text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  old_row jsonb,
  new_row jsonb,
  actor uuid,
  at timestamptz not null default now()
);
alter table core.audit_log enable row level security;
create policy audit_read on core.audit_log for select to authenticated
  using (core.has_role('admin') or core.has_role('executive'));
grant select on core.audit_log to authenticated;

-- Row audit trigger. TG_ARGV[0] = primary-key column name (composite keys: comma-separated).
create function core.audit_row() returns trigger
  language plpgsql security definer set search_path = ''
as $$
declare
  src jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  pk text;
begin
  select string_agg(src ->> trim(k), '|') into pk
  from unnest(string_to_array(tg_argv[0], ',')) as k;
  insert into core.audit_log (table_name, row_pk, action, old_row, new_row, actor)
  values (
    tg_table_name, coalesce(pk, ''), tg_op,
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end,
    auth.uid()
  );
  return null;
end
$$;

create trigger profiles_audit after insert or update or delete on core.profiles
  for each row execute function core.audit_row('id');
