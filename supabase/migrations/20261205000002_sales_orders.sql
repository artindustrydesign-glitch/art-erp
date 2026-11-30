-- Sales production orders (1 order = 1 FG = 1 WO), lines, frozen BOM snapshots, document numbers, events.

create type sales.order_status as enum ('draft', 'awaiting_due', 'awaiting_approval', 'released', 'cancelled');

create table sales.production_orders (
  order_id uuid primary key default gen_random_uuid(),
  team text not null check (team in ('export', 'domestic')),
  customer_id uuid not null references core.customers (customer_id),
  fg_code text not null references core.fg_master (fg_code),
  pi_no text,
  mpi_ref text,
  container_no int check (container_no > 0),
  container_total int check (container_total > 0),
  order_date date not null default (now() at time zone 'Asia/Bangkok')::date,
  requested_due_date date,
  shipping_mark text,
  notes text,
  status sales.order_status not null default 'draft',
  prelim_due_date date,
  prelim_due_by uuid,
  wo_no text unique,
  approved_by uuid,
  approved_at timestamptz,
  returned_reason text,
  cancelled_reason text,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table sales.production_order_lines (
  order_id uuid not null references sales.production_orders (order_id) on delete cascade,
  line_no int not null check (line_no > 0),
  customer_code text,
  design_id text not null references core.designs (design_id),
  rolls_ordered int not null check (rolls_ordered > 0),
  rolls_produced int not null default 0 check (rolls_produced >= 0),
  primary key (order_id, line_no),
  unique (order_id, design_id)
);

create table sales.wo_bom_snapshots (
  order_id uuid primary key references sales.production_orders (order_id),
  wo_no text not null,
  snapshot jsonb not null,
  created_by uuid,
  created_at timestamptz not null default now()
);

create table core.doc_sequences (
  seq_key text primary key,
  last_no int not null
);

create table core.events (
  event_id bigserial primary key,
  event_type text not null,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  consumed_at timestamptz
);

-- 'export' / 'domestic' for sales staff, null otherwise.
create function core.my_sales_team() returns text
  language sql stable security definer set search_path = ''
as $$
  select case
    when core.has_role('sales_export') and not 'admin' = any (p.roles) then 'export'
    when core.has_role('sales_domestic') and not 'admin' = any (p.roles) then 'domestic'
    when 'admin' = any (p.roles) then null
  end
  from core.profiles p where p.id = auth.uid() and p.active
$$;
revoke all on function core.my_sales_team() from public;
grant execute on function core.my_sales_team() to authenticated;

-- Who may read non-draft orders outside sales.
create function core.reads_released_orders() returns boolean
  language sql stable security definer set search_path = ''
as $$ select core.has_role('planner') or core.has_role('production') or core.has_role('executive') $$;
revoke all on function core.reads_released_orders() from public;
grant execute on function core.reads_released_orders() to authenticated;

grant usage on schema sales to authenticated;

alter table sales.production_orders enable row level security;
create policy orders_read on sales.production_orders for select to authenticated
  using ((select core.is_sales()) or ((select core.reads_released_orders()) and status <> 'draft'));
create policy orders_insert on sales.production_orders for insert to authenticated
  with check (status = 'draft' and team = (select core.my_sales_team()));
create policy orders_update on sales.production_orders for update to authenticated
  using (status = 'draft' and team = (select core.my_sales_team()))
  with check (status = 'draft' and team = (select core.my_sales_team()));
create policy orders_delete on sales.production_orders for delete to authenticated
  using (status = 'draft' and team = (select core.my_sales_team()));
grant select, insert, update, delete on sales.production_orders to authenticated;

alter table sales.production_order_lines enable row level security;
create policy lines_read on sales.production_order_lines for select to authenticated
  using (exists (select 1 from sales.production_orders o where o.order_id = production_order_lines.order_id));
create policy lines_write on sales.production_order_lines for all to authenticated
  using (exists (select 1 from sales.production_orders o where o.order_id = production_order_lines.order_id
                 and o.status = 'draft' and o.team = (select core.my_sales_team())))
  with check (exists (select 1 from sales.production_orders o where o.order_id = production_order_lines.order_id
                      and o.status = 'draft' and o.team = (select core.my_sales_team())));
grant select, insert, update, delete on sales.production_order_lines to authenticated;

alter table sales.wo_bom_snapshots enable row level security;
create policy snapshots_read on sales.wo_bom_snapshots for select to authenticated
  using ((select core.reads_released_orders()) or (select core.has_role('bom_admin')));
grant select on sales.wo_bom_snapshots to authenticated;

alter table core.doc_sequences enable row level security; -- no policies, no grants: functions only

alter table core.events enable row level security;
create policy events_read on core.events for select to authenticated using ((select core.has_role('planner')));
grant select on core.events to authenticated;

create trigger orders_audit after insert or update or delete on sales.production_orders
  for each row execute function core.audit_row('order_id');
create trigger lines_audit after insert or update or delete on sales.production_order_lines
  for each row execute function core.audit_row('order_id,line_no');

create function sales.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger orders_touch before update on sales.production_orders
  for each row execute function sales.touch_updated_at();
