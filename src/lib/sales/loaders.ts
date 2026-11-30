import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchAll } from '../supabase/fetchAll';
import { createAdminSupabase } from '../supabase/admin';
import { fgSpecFromRow, loadBomContext, type FgDbRow } from '../bom/loadContext';
import type { BomContext, FgSpec } from '../bom/types';
import type { ColorContext } from '../bom/woLine';
import type { FgCatalogItem } from '../bom/matchFg';
import type { OrderHeader, OrderLineInput, OrderStatus } from './types';

const core = (db: SupabaseClient) => db.schema('core');
const sales = (db: SupabaseClient) => db.schema('sales');

/**
 * BOM context for server-side validation. Formulas are read with the server-only privileged client because
 * RLS hides them from sales roles (company rule: formulas visible to production and planning only).
 * Never send this context to a sales user's browser.
 */
export async function loadBomAndColorContext(db: SupabaseClient): Promise<BomContext & ColorContext> {
  const fdb = createAdminSupabase();
  const [settings, formulas, formulaLines, sf, designs, aliases, colors] = await Promise.all([
    fetchAll<{ setting_name: string; setting_value: string | null }>((a, b) => core(db).from('settings').select('setting_name, setting_value').range(a, b)),
    fetchAll<{ formula_code: string; formula_type: string; density: string | null }>((a, b) => core(fdb).from('formula_header').select('formula_code, formula_type, density').range(a, b)),
    fetchAll<{ formula_code: string; rm_code: string; qty: string }>((a, b) => core(fdb).from('formula_line').select('formula_code, rm_code, qty').order('formula_code').order('rm_code').range(a, b)),
    fetchAll<{ sf_code: string; sf_type: string; width_in: string | null; thickness_mm: string | null; roll_length_yd: string | null; back_print: string | null; weight_std: string | null; speed_plan: string | null }>(
      (a, b) => core(db).from('sf_master').select('sf_code, sf_type, width_in, thickness_mm, roll_length_yd, back_print, weight_std, speed_plan').range(a, b)),
    fetchAll<{ design_id: string; design_status: string | null; print_color_raw: string | null }>((a, b) => core(db).from('designs').select('design_id, design_status, print_color_raw').order('design_id').range(a, b)),
    fetchAll<{ alias_name: string; color_name: string | null }>((a, b) => core(db).from('color_alias').select('alias_name, color_name').range(a, b)),
    fetchAll<{ color_name: string; formula_code: string | null }>((a, b) => core(db).from('print_color').select('color_name, formula_code').range(a, b)),
  ]);
  const base = loadBomContext({ settings, formulas, formulaLines, sf });
  return {
    ...base,
    designs: new Map(designs.map(d => [d.design_id, { status: d.design_status ?? '', printColorRaw: d.print_color_raw ?? '' }])),
    colorAlias: new Map(aliases.filter(a => a.color_name).map(a => [a.alias_name.trim(), a.color_name!])),
    printColorFormula: new Map(colors.filter(c => c.formula_code).map(c => [c.color_name, c.formula_code!])),
  };
}

export async function loadFgRow(db: SupabaseClient, fgCode: string): Promise<FgSpec> {
  const { data, error } = await core(db).from('fg_master').select('*').eq('fg_code', fgCode).single();
  if (error) throw new Error(`ไม่พบ FG ${fgCode}`);
  return fgSpecFromRow(data as FgDbRow);
}

export async function loadFgCatalog(db: SupabaseClient): Promise<FgCatalogItem[]> {
  const rows = await fetchAll<Record<string, unknown>>((a, b) => core(db).from('fg_master')
    .select('fg_code, ref_customers, width_input, thickness_mm, length, length_uom, emboss_front, emboss_back, core_spec, active, weight_min, weight_std, weight_max')
    .order('fg_code').range(a, b));
  return rows.map(r => ({
    code: r.fg_code as string, refCustomers: (r.ref_customers as string[]) ?? [], widthInput: r.width_input as string,
    thicknessMm: Number(r.thickness_mm), length: Number(r.length), lengthUom: r.length_uom as 'Y' | 'M',
    embossFront: (r.emboss_front as string | null) ?? null, embossBack: (r.emboss_back as string | null) ?? null,
    coreSpec: (r.core_spec as string | null) ?? '', active: r.active as boolean,
    weightMin: r.weight_min == null ? null : Number(r.weight_min), weightStd: r.weight_std == null ? null : Number(r.weight_std),
    weightMax: r.weight_max == null ? null : Number(r.weight_max),
  }));
}

export interface OrderRow {
  orderId: string; team: 'export' | 'domestic'; customerId: string; customerName: string; fgCode: string; status: OrderStatus;
  header: OrderHeader; prelimDueDate: string | null; woNo: string | null; approvedAt: string | null; approvedBy: string | null;
  returnedReason: string | null; cancelledReason: string | null; createdAt: string; createdBy: string; fgSpec: { specText: string } | null; lines: (OrderLineInput & { rollsProduced: number; imageFileId: string | null })[];
}

export async function loadOrder(db: SupabaseClient, orderId: string): Promise<OrderRow | null> {
  const { data: o } = await sales(db).from('production_orders').select('*').eq('order_id', orderId).maybeSingle();
  if (!o) return null;
  const [{ data: lines }, { data: cust }] = await Promise.all([
    sales(db).from('production_order_lines').select('*').eq('order_id', orderId).order('line_no'),
    core(db).from('customers').select('name').eq('customer_id', o.customer_id).maybeSingle(),
  ]);
  const images = await loadDesignImages(db, (lines ?? []).map(l => l.design_id as string));
  return {
    orderId: o.order_id, team: o.team, customerId: o.customer_id, customerName: cust?.name ?? '', fgCode: o.fg_code, status: o.status,
    header: {
      piNo: o.pi_no, mpiRef: o.mpi_ref, containerNo: o.container_no, containerTotal: o.container_total, orderDate: o.order_date,
      requestedDueDate: o.requested_due_date, shippingMark: o.shipping_mark, notes: o.notes,
    },
    prelimDueDate: o.prelim_due_date, woNo: o.wo_no, approvedAt: o.approved_at, approvedBy: o.approved_by,
    returnedReason: o.returned_reason, cancelledReason: o.cancelled_reason, createdAt: o.created_at, createdBy: o.created_by, fgSpec: o.fg_spec,
    lines: (lines ?? []).map(l => ({ lineNo: l.line_no, customerCode: l.customer_code ?? '', designId: l.design_id, rollsOrdered: l.rolls_ordered, rollsProduced: l.rolls_produced,
      imageFileId: images.get(l.design_id) ?? null })),
  };
}

/** Drive file id of each design's picture (null when Design Master has none). */
export async function loadDesignImages(db: SupabaseClient, designIds: string[]): Promise<Map<string, string | null>> {
  const ids = [...new Set(designIds)];
  if (ids.length === 0) return new Map();
  const { data } = await core(db).from('designs').select('design_id, image_file_id').in('design_id', ids);
  return new Map(((data ?? []) as { design_id: string; image_file_id: string | null }[]).map(d => [d.design_id, d.image_file_id]));
}

export async function loadCustomers(db: SupabaseClient): Promise<{ customerId: string; name: string }[]> {
  const rows = await fetchAll<{ customer_id: string; name: string }>((a, b) => core(db).from('customers').select('customer_id, name').eq('active', true).order('name').range(a, b));
  return rows.map(r => ({ customerId: r.customer_id, name: r.name }));
}

export async function loadDesignList(db: SupabaseClient): Promise<{ id: string; status: string; imageFileId: string | null }[]> {
  const rows = await fetchAll<{ design_id: string; design_status: string | null; image_file_id: string | null }>((a, b) =>
    core(db).from('designs').select('design_id, design_status, image_file_id').order('design_id').range(a, b));
  return rows.map(r => ({ id: r.design_id, status: r.design_status ?? '', imageFileId: r.image_file_id }));
}
