-- Company rule: admin sees everything but cannot act in another department's functions.
-- has_role() no longer treats admin as holding every role, so every write path (policies and definer functions that
-- check a department role) now excludes admin. Read paths add admin explicitly. Admin keeps user management (profiles).

create or replace function core.has_role(r core.app_role) returns boolean
  language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from core.profiles p where p.id = auth.uid() and p.active and r = any (p.roles))
$$;

-- Read-only helpers: department readers plus admin.
create or replace function core.reads_released_orders() returns boolean
  language sql stable security definer set search_path = ''
as $$ select core.has_role('planner') or core.has_role('production') or core.has_role('executive') or core.has_role('admin') $$;

create or replace function core.can_see_formulas() returns boolean
  language sql stable security definer set search_path = ''
as $$ select core.has_role('planner') or core.has_role('production') or core.has_role('bom_admin') or core.has_role('admin') $$;

-- Admin also reads drafts of every team (sales staff already read all orders).
drop policy orders_read on sales.production_orders;
create policy orders_read on sales.production_orders for select to authenticated
  using ((select core.is_sales()) or (select core.has_role('admin'))
         or ((select core.reads_released_orders()) and status <> 'draft'));

drop policy events_read on core.events;
create policy events_read on core.events for select to authenticated
  using ((select core.has_role('planner')) or (select core.has_role('admin')));

-- Fix: "o.team = my_sales_team()" is NULL for users without a sales team, and "not (NULL or false)" is NULL, which
-- skipped the raise — any non-sales user could cancel draft / awaiting_due orders. Compare with coalesce(..., false).
create or replace function sales.cancel_order(p_order uuid, p_reason text) returns void
  language plpgsql security definer set search_path = ''
as $$
declare o sales.production_orders;
begin
  if coalesce(trim(p_reason), '') = '' then raise exception 'ต้องระบุเหตุผลที่ยกเลิก'; end if;
  select * into o from sales.production_orders where order_id = p_order for update;
  if o is null then raise exception 'ไม่พบใบสั่งผลิต'; end if;
  if not coalesce((o.status in ('draft', 'awaiting_due') and o.team = core.my_sales_team())
       or (o.status in ('draft', 'awaiting_due', 'awaiting_approval') and core.has_role('sales_manager')), false) then
    raise exception 'ไม่มีสิทธิ์ยกเลิกใบสั่งผลิตนี้';
  end if;
  update sales.production_orders set status = 'cancelled', cancelled_reason = trim(p_reason) where order_id = p_order;
end
$$;

-- Formula secrecy: the audit log stores full formula rows (qty, density). Executives read the audit log but must not
-- see formulas, so formula tables are readable there only by formula readers (planning, production, bom_admin, admin).
drop policy audit_read on core.audit_log;
create policy audit_read on core.audit_log for select to authenticated
  using ((select core.has_role('admin'))
         or ((select core.has_role('executive'))
             and (table_name not in ('formula_header', 'formula_line') or (select core.can_see_formulas()))));
