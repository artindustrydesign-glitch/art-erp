-- Order status transitions. All status changes go through these functions; RLS blocks direct edits outside draft.

-- Next document number <prefix>-YYMM-NNNN (YY = Buddhist-era year, month in Asia/Bangkok). Row lock makes it concurrency-safe.
create function core.next_doc_no(p_prefix text, p_at timestamptz) returns text
  language plpgsql security definer set search_path = ''
as $$
declare
  l timestamp := p_at at time zone 'Asia/Bangkok';
  yymm text := lpad(((extract(year from l)::int + 543) % 100)::text, 2, '0') || to_char(l, 'MM');
  k text := p_prefix || '-' || yymm;
  n int;
begin
  insert into core.doc_sequences (seq_key, last_no) values (k, 1)
  on conflict (seq_key) do update set last_no = core.doc_sequences.last_no + 1
  returning last_no into n;
  return k || '-' || lpad(n::text, 4, '0');
end
$$;
revoke all on function core.next_doc_no(text, timestamptz) from public;

create function sales.submit_order(p_order uuid) returns void
  language plpgsql security definer set search_path = ''
as $$
declare o sales.production_orders;
begin
  select * into o from sales.production_orders where order_id = p_order for update;
  if o is null or o.team is distinct from core.my_sales_team() then raise exception 'ไม่มีสิทธิ์ส่งใบสั่งผลิตนี้'; end if;
  if o.status <> 'draft' then raise exception 'ส่งได้เฉพาะใบสั่งที่เป็นร่าง'; end if;
  if not exists (select 1 from sales.production_order_lines where order_id = p_order) then
    raise exception 'ต้องมีอย่างน้อย 1 ลาย';
  end if;
  update sales.production_orders set status = 'awaiting_due', returned_reason = null where order_id = p_order;
end
$$;

create function sales.confirm_due(p_order uuid, p_due date) returns void
  language plpgsql security definer set search_path = ''
as $$
declare o sales.production_orders;
begin
  if not core.has_role('planner') then raise exception 'ไม่มีสิทธิ์ยืนยันวันนัด'; end if;
  select * into o from sales.production_orders where order_id = p_order for update;
  if o is null or o.status <> 'awaiting_due' then raise exception 'ใบสั่งนี้ไม่ได้รอยืนยันวันนัด'; end if;
  if p_due is null or p_due < (now() at time zone 'Asia/Bangkok')::date then raise exception 'วันนัดต้องไม่ใช่วันที่ผ่านมาแล้ว'; end if;
  update sales.production_orders
     set prelim_due_date = p_due, prelim_due_by = auth.uid(), status = 'awaiting_approval'
   where order_id = p_order;
end
$$;

create function sales.return_to_draft(p_order uuid, p_reason text) returns void
  language plpgsql security definer set search_path = ''
as $$
declare o sales.production_orders;
begin
  if coalesce(trim(p_reason), '') = '' then raise exception 'ต้องระบุเหตุผลที่ส่งกลับ'; end if;
  select * into o from sales.production_orders where order_id = p_order for update;
  if o is null then raise exception 'ไม่พบใบสั่งผลิต'; end if;
  if not ((o.status = 'awaiting_due' and core.has_role('planner'))
       or (o.status = 'awaiting_approval' and core.has_role('sales_manager'))) then
    raise exception 'ไม่มีสิทธิ์ส่งกลับใบสั่งผลิตนี้';
  end if;
  update sales.production_orders
     set status = 'draft', returned_reason = trim(p_reason), prelim_due_date = null, prelim_due_by = null
   where order_id = p_order;
end
$$;

create function sales.cancel_order(p_order uuid, p_reason text) returns void
  language plpgsql security definer set search_path = ''
as $$
declare o sales.production_orders;
begin
  if coalesce(trim(p_reason), '') = '' then raise exception 'ต้องระบุเหตุผลที่ยกเลิก'; end if;
  select * into o from sales.production_orders where order_id = p_order for update;
  if o is null then raise exception 'ไม่พบใบสั่งผลิต'; end if;
  if not ((o.status in ('draft', 'awaiting_due') and o.team = core.my_sales_team())
       or (o.status in ('draft', 'awaiting_due', 'awaiting_approval') and core.has_role('sales_manager'))) then
    raise exception 'ไม่มีสิทธิ์ยกเลิกใบสั่งผลิตนี้';
  end if;
  update sales.production_orders set status = 'cancelled', cancelled_reason = trim(p_reason) where order_id = p_order;
end
$$;

-- Approve: assigns the WO number, stores the frozen BOM snapshot, locks the order, emits the release event.
create function sales.approve_order(p_order uuid, p_snapshot jsonb) returns text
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
     set status = 'released', wo_no = wo, approved_by = auth.uid(), approved_at = now()
   where order_id = p_order;
  insert into core.events (event_type, payload)
  values ('production_order.released', jsonb_build_object('order_id', p_order, 'wo_no', wo, 'fg_code', o.fg_code));
  return wo;
end
$$;

do $$
declare f text;
begin
  foreach f in array array['sales.submit_order(uuid)', 'sales.confirm_due(uuid, date)', 'sales.return_to_draft(uuid, text)',
                           'sales.cancel_order(uuid, text)', 'sales.approve_order(uuid, jsonb)']
  loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end
$$;
