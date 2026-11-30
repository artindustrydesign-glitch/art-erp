-- Final-review hardening for Plan 2.
-- 1) Column-level write grants: RLS limits rows, these limit columns. Sales may only write the fields on the paper form;
--    status, WO number, due date, approver, creator and produced rolls are set by definer functions only.
-- 2) Approval freezes the FG spec on the order (sales can read it; the BOM snapshot itself stays hidden from sales).
-- 3) submit_order refuses cancelled designs even when called directly.

revoke insert, update on sales.production_orders from authenticated;
grant insert (team, customer_id, fg_code, pi_no, mpi_ref, container_no, container_total, order_date, requested_due_date, shipping_mark, notes)
  on sales.production_orders to authenticated;
grant update (customer_id, fg_code, pi_no, mpi_ref, container_no, container_total, order_date, requested_due_date, shipping_mark, notes)
  on sales.production_orders to authenticated;

revoke insert, update on sales.production_order_lines from authenticated;
grant insert (order_id, line_no, customer_code, design_id, rolls_ordered) on sales.production_order_lines to authenticated;
grant update (line_no, customer_code, design_id, rolls_ordered) on sales.production_order_lines to authenticated;

revoke insert, update on core.fg_requests from authenticated;
grant insert (customer_id, width_input, thickness_mm, length, length_uom, emboss_front, emboss_back, core_spec, note)
  on core.fg_requests to authenticated;
grant update (status, fg_code, note, resolved_by, resolved_at) on core.fg_requests to authenticated;

alter table sales.production_orders add column fg_spec jsonb;

create or replace function sales.submit_order(p_order uuid) returns void
  language plpgsql security definer set search_path = ''
as $$
declare
  o sales.production_orders;
  bad text;
begin
  select * into o from sales.production_orders where order_id = p_order for update;
  if o is null or o.team is distinct from core.my_sales_team() then raise exception 'ไม่มีสิทธิ์ส่งใบสั่งผลิตนี้'; end if;
  if o.status <> 'draft' then raise exception 'ส่งได้เฉพาะใบสั่งที่เป็นร่าง'; end if;
  if not exists (select 1 from sales.production_order_lines where order_id = p_order) then
    raise exception 'ต้องมีอย่างน้อย 1 ลาย';
  end if;
  select l.design_id into bad
    from sales.production_order_lines l join core.designs d on d.design_id = l.design_id
   where l.order_id = p_order and d.design_status = 'ยกเลิก' limit 1;
  if bad is not null then raise exception 'ลายถูกยกเลิก: %', bad; end if;
  update sales.production_orders set status = 'awaiting_due', returned_reason = null where order_id = p_order;
end
$$;

create or replace function sales.approve_order(p_order uuid, p_snapshot jsonb) returns text
  language plpgsql security definer set search_path = ''
as $$
declare
  o sales.production_orders;
  n_lines int;
  wo text;
begin
  if not core.has_role('sales_manager') then raise exception 'ไม่สามารถอนุมัติ: ไม่มีสิทธิ์ผู้จัดการฝ่ายขาย'; end if;
  select * into o from sales.production_orders where order_id = p_order for update;
  if o is null or o.status <> 'awaiting_approval' then raise exception 'ไม่สามารถอนุมัติ: ใบสั่งไม่ได้อยู่ในสถานะรออนุมัติ'; end if;
  if o.prelim_due_date is null then raise exception 'ไม่สามารถอนุมัติ: วางแผนยังไม่ยืนยันวันนัด'; end if;
  select count(*) into n_lines from sales.production_order_lines where order_id = p_order;
  if p_snapshot is null or jsonb_typeof(p_snapshot -> 'lines') <> 'array'
     or jsonb_array_length(p_snapshot -> 'lines') <> n_lines
     or p_snapshot ->> 'fgCode' is distinct from o.fg_code then
    raise exception 'ไม่สามารถอนุมัติ: ข้อมูล BOM ไม่ตรงกับใบสั่งผลิต กรุณาโหลดหน้าใหม่';
  end if;

  wo := core.next_doc_no('WO', now());
  insert into sales.wo_bom_snapshots (order_id, wo_no, snapshot, created_by) values (p_order, wo, p_snapshot, auth.uid());
  update sales.production_orders
     set status = 'released', wo_no = wo, approved_by = auth.uid(), approved_at = now(), fg_spec = p_snapshot -> 'fgSpec'
   where order_id = p_order;
  insert into core.events (event_type, payload)
  values ('production_order.released', jsonb_build_object('order_id', p_order, 'wo_no', wo, 'fg_code', o.fg_code));
  return wo;
end
$$;
