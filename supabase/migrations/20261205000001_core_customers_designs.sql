-- Customers, designs (from Design Master), and new-FG requests from sales.

create table core.customers (
  customer_id uuid primary key default gen_random_uuid(),
  name text not null unique,
  team text check (team in ('export', 'domestic')),
  active boolean not null default true,
  note text
);

create table core.designs (
  design_id text primary key,
  pattern_code text,
  color_no text,
  design_status text,
  print_color_raw text,
  synced_at timestamptz not null default now()
);

create table core.fg_requests (
  request_id uuid primary key default gen_random_uuid(),
  customer_id uuid references core.customers (customer_id),
  width_input text not null,
  thickness_mm numeric(8, 4) not null,
  length numeric(10, 2) not null,
  length_uom text not null check (length_uom in ('Y', 'M')),
  emboss_front text,
  emboss_back text,
  core_spec text,
  note text,
  status text not null default 'open' check (status in ('open', 'done', 'rejected')),
  fg_code text references core.fg_master (fg_code),
  requested_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  resolved_by uuid,
  resolved_at timestamptz
);

create function core.is_sales() returns boolean
  language sql stable security definer set search_path = ''
as $$ select core.has_role('sales_export') or core.has_role('sales_domestic') or core.has_role('sales_manager') $$;
revoke all on function core.is_sales() from public;
grant execute on function core.is_sales() to authenticated;

alter table core.customers enable row level security;
create policy customers_read on core.customers for select to authenticated using ((select core.is_active_user()));
create policy customers_insert on core.customers for insert to authenticated with check ((select core.is_sales()));
create policy customers_update on core.customers for update to authenticated
  using ((select core.is_sales())) with check ((select core.is_sales()));

alter table core.designs enable row level security;
create policy designs_read on core.designs for select to authenticated using ((select core.is_active_user()));
create policy designs_write on core.designs for all to authenticated
  using ((select core.has_role('bom_admin'))) with check ((select core.has_role('bom_admin')));

alter table core.fg_requests enable row level security;
create policy fg_requests_read on core.fg_requests for select to authenticated using ((select core.is_active_user()));
create policy fg_requests_insert on core.fg_requests for insert to authenticated with check ((select core.is_sales()));
create policy fg_requests_update on core.fg_requests for update to authenticated
  using ((select core.has_role('bom_admin'))) with check ((select core.has_role('bom_admin')));

grant select, insert, update on core.customers, core.fg_requests to authenticated;
grant select, insert, update, delete on core.designs to authenticated;

create trigger customers_audit after insert or update or delete on core.customers
  for each row execute function core.audit_row('customer_id');
create trigger designs_audit after insert or update or delete on core.designs
  for each row execute function core.audit_row('design_id');
create trigger fg_requests_audit after insert or update or delete on core.fg_requests
  for each row execute function core.audit_row('request_id');

-- Next FG code (FG-NNNN). Serialised so two admins never get the same code.
create function core.next_fg_code() returns text
  language plpgsql security definer set search_path = ''
as $$
declare n int;
begin
  if not core.has_role('bom_admin') then raise exception 'ไม่มีสิทธิ์สร้าง FG'; end if;
  perform pg_advisory_xact_lock(hashtext('fg_code'));
  select coalesce(max(substring(fg_code from '^FG-(\d+)$')::int), 0) + 1 into n from core.fg_master;
  return 'FG-' || lpad(n::text, 4, '0');
end
$$;
revoke all on function core.next_fg_code() from public;
grant execute on function core.next_fg_code() to authenticated;
