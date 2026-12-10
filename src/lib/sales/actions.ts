'use server';

import { revalidatePath } from 'next/cache';
import { createServerSupabase } from '../supabase/server';
import type { SpecCriteria } from '../bom/matchFg';
import { fgSpecText } from '../bom/specText';
import { loadBomAndColorContext, loadFgRow, loadOrder } from './loaders';
import type { OrderCheck, OrderHeader, OrderLineInput } from './types';
import { validateOrder } from './validate';
import { approveOrderWith, guard, submitOrderWith, toRpcError, type ActionResult, type WorkflowDeps } from './workflow';

async function deps(): Promise<WorkflowDeps & { db: Awaited<ReturnType<typeof createServerSupabase>> }> {
  const db = await createServerSupabase();
  return {
    db,
    async loadOrder(orderId) {
      const o = await loadOrder(db, orderId);
      if (!o) throw new Error('ไม่พบใบสั่งผลิต');
      const { data: row } = await db.schema('core').from('fg_master').select('*').eq('fg_code', o.fgCode).single();
      const num = (v: unknown) => (v == null ? null : Number(v));
      const fgSpec = { specText: fgSpecText(row), weightMin: num(row.weight_min), weightStd: num(row.weight_std), weightMax: num(row.weight_max) };
      return { fg: await loadFgRow(db, o.fgCode), lines: o.lines, fgSpec };
    },
    loadContext: () => loadBomAndColorContext(db),
    rpc: async (fn, args) => {
      const { data, error } = await db.schema('sales').rpc(fn, args);
      return { data, error };
    },
  };
}

const clean = (s: string | null | undefined) => (s ?? '').trim() || null;

export interface SaveDraftInput {
  orderId?: string; customerId: string; fgCode: string; header: OrderHeader; lines: OrderLineInput[];
}

/** Saves a draft (new or existing) and returns the BOM check so the form can show what blocks submission. */
export async function saveDraft(input: SaveDraftInput): Promise<ActionResult<{ check?: OrderCheck }>> {
  return guard(() => saveDraftImpl(input));
}

async function saveDraftImpl(input: SaveDraftInput): Promise<ActionResult<{ check?: OrderCheck }>> {
  const d = await deps();
  const sales = d.db.schema('sales');
  const lines = input.lines
    .filter(l => l.designId.trim() !== '')
    .map((l, i) => ({ ...l, lineNo: i + 1, designId: l.designId.trim(), customerCode: l.customerCode.trim() }));

  // Structural problems the database would reject: report them in Thai before writing anything.
  const ctx = await d.loadContext();
  const seen = new Set<string>();
  for (const l of lines) {
    if (!Number.isInteger(l.rollsOrdered) || l.rollsOrdered <= 0) return { ok: false, error: `รายการที่ ${l.lineNo}: จำนวนม้วนต้องเป็นจำนวนเต็มมากกว่า 0` };
    if (!ctx.designs.has(l.designId)) return { ok: false, error: `รายการที่ ${l.lineNo}: ไม่พบรหัสลาย ${l.designId}` };
    const k = l.designId.toLowerCase();
    if (seen.has(k)) return { ok: false, error: `รายการที่ ${l.lineNo}: ลายซ้ำ ${l.designId}` };
    seen.add(k);
  }

  const h = input.header;
  const row = {
    customer_id: input.customerId, fg_code: input.fgCode, pi_no: clean(h.piNo), mpi_ref: clean(h.mpiRef),
    container_no: h.containerNo || null, container_total: h.containerTotal || null, requested_due_date: h.requestedDueDate || null,
    shipping_mark: clean(h.shippingMark), notes: clean(h.notes), ...(h.orderDate ? { order_date: h.orderDate } : {}),
  };

  let orderId = input.orderId;
  if (orderId) {
    const { error, count } = await sales.from('production_orders').update(row, { count: 'exact' }).eq('order_id', orderId);
    if (error) return { ok: false, error: `${toRpcError(error)} (แก้หัวใบสั่ง: ${error.message})` };
    if (count === 0) return { ok: false, error: 'แก้ไขไม่ได้: ใบสั่งนี้ไม่ใช่ร่างของทีมคุณ' };
    const del = await sales.from('production_order_lines').delete().eq('order_id', orderId);
    if (del.error) return { ok: false, error: `${toRpcError(del.error)} (ลบรายการลายเดิม: ${del.error.message})` };
  } else {
    const { data: team } = await d.db.schema('core').rpc('my_sales_team');
    if (!team) return { ok: false, error: 'บัญชีนี้ไม่ได้อยู่ในทีมขาย (ส่งออก/ในประเทศ)' };
    const { data, error } = await sales.from('production_orders').insert({ ...row, team }).select('order_id').single();
    if (error) return { ok: false, error: `${toRpcError(error)} (สร้างใบสั่ง: ${error.message})` };
    orderId = data.order_id as string;
  }
  if (lines.length) {
    const { error } = await sales.from('production_order_lines').insert(lines.map(l => ({
      order_id: orderId, line_no: l.lineNo, design_id: l.designId, customer_code: l.customerCode || null, rolls_ordered: l.rollsOrdered,
    })));
    if (error) return { ok: false, error: `${toRpcError(error)} (บันทึกรายการลาย: ${error.message})` };
  }

  const check = validateOrder(await loadFgRow(d.db, input.fgCode), lines, ctx);
  revalidatePath('/sales');
  return { ok: true, id: orderId, check };
}

export async function submitOrder(orderId: string): Promise<ActionResult> {
  return guard(() => submitOrderImpl(orderId));
}

async function submitOrderImpl(orderId: string): Promise<ActionResult> {
  const r = await submitOrderWith(await deps(), orderId);
  revalidatePath(`/sales/${orderId}`);
  revalidatePath('/sales');
  return r;
}

export async function cancelOrder(orderId: string, reason: string): Promise<ActionResult> {
  return guard(() => cancelOrderImpl(orderId, reason));
}

async function cancelOrderImpl(orderId: string, reason: string): Promise<ActionResult> {
  const { rpc } = await deps();
  const { error } = await rpc('cancel_order', { p_order: orderId, p_reason: reason });
  revalidatePath(`/sales/${orderId}`);
  return error ? { ok: false, error: toRpcError(error) } : { ok: true, id: orderId };
}

export async function addCustomer(name: string): Promise<ActionResult<{ customerId?: string }>> {
  return guard(() => addCustomerImpl(name));
}

async function addCustomerImpl(name: string): Promise<ActionResult<{ customerId?: string }>> {
  const n = name.trim().replace(/\s+/g, ' ');
  if (!n) return { ok: false, error: 'กรุณาใส่ชื่อลูกค้า' };
  const { db } = await deps();
  const { data, error } = await db.schema('core').from('customers').insert({ name: n }).select('customer_id').single();
  if (error) return { ok: false, error: /duplicate key/.test(error.message) ? 'มีลูกค้าชื่อนี้อยู่แล้ว' : toRpcError(error) };
  return { ok: true, customerId: data.customer_id as string };
}

export async function requestNewFg(spec: Required<SpecCriteria> & { customerId: string; note?: string }): Promise<ActionResult> {
  return guard(() => requestNewFgImpl(spec));
}

async function requestNewFgImpl(spec: Required<SpecCriteria> & { customerId: string; note?: string }): Promise<ActionResult> {
  const { db } = await deps();
  const { error } = await db.schema('core').from('fg_requests').insert({
    customer_id: spec.customerId, width_input: spec.widthInput, thickness_mm: spec.thicknessMm, length: spec.length,
    length_uom: spec.lengthUom, emboss_front: spec.embossFront, emboss_back: spec.embossBack, core_spec: spec.coreSpec, note: clean(spec.note),
  });
  return error ? { ok: false, error: toRpcError(error) } : { ok: true };
}

export async function confirmDue(orderId: string, dueIso: string): Promise<ActionResult> {
  return guard(() => confirmDueImpl(orderId, dueIso));
}

async function confirmDueImpl(orderId: string, dueIso: string): Promise<ActionResult> {
  const { rpc } = await deps();
  const { error } = await rpc('confirm_due', { p_order: orderId, p_due: dueIso });
  revalidatePath('/planning/inbox');
  return error ? { ok: false, error: toRpcError(error) } : { ok: true, id: orderId };
}

export async function returnToDraft(orderId: string, reason: string): Promise<ActionResult> {
  return guard(() => returnToDraftImpl(orderId, reason));
}

async function returnToDraftImpl(orderId: string, reason: string): Promise<ActionResult> {
  const { rpc } = await deps();
  const { error } = await rpc('return_to_draft', { p_order: orderId, p_reason: reason });
  revalidatePath('/planning/inbox');
  revalidatePath(`/sales/${orderId}`);
  return error ? { ok: false, error: toRpcError(error) } : { ok: true, id: orderId };
}

export async function approveOrder(orderId: string): Promise<ActionResult<{ woNo?: string }>> {
  return guard(() => approveOrderImpl(orderId));
}

async function approveOrderImpl(orderId: string): Promise<ActionResult<{ woNo?: string }>> {
  const r = await approveOrderWith(await deps(), orderId);
  revalidatePath(`/sales/${orderId}`);
  revalidatePath('/sales');
  revalidatePath('/planning/inbox');
  return r;
}
