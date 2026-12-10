import type { BomContext, FgSpec } from '../bom/types';
import type { ColorContext } from '../bom/woLine';
import type { OrderLineInput } from './types';
import { buildSnapshot, type FrozenFgSpec } from './snapshot';
import { validateOrder } from './validate';

export type ActionResult<T = object> = ({ ok: true; id?: string } & T) | { ok: false; error: string };

type RpcResult = { data: unknown; error: { message: string } | null };
export interface WorkflowDeps {
  loadOrder(orderId: string): Promise<{ fg: FgSpec; lines: OrderLineInput[]; fgSpec?: FrozenFgSpec }>;
  loadContext(): Promise<BomContext & ColorContext>;
  rpc(fn: string, args: Record<string, unknown>): Promise<RpcResult>;
}

const GENERIC = 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง';

/** Turns a Postgres / PostgREST error into a Thai message for the user. */
export function toRpcError(e: unknown): string {
  const msg = typeof e === 'object' && e !== null && 'message' in e ? String((e as { message: unknown }).message) : '';
  if (!msg) return GENERIC;
  if (/row-level security|permission denied/.test(msg)) return 'ไม่มีสิทธิ์ทำรายการนี้';
  if (/duplicate key.*design_id/.test(msg)) return 'มีลายซ้ำในใบสั่งผลิต';
  const thai = msg.replace(/^ERROR:\s*/, '').split('\n')[0].trim();
  return /[฀-๿]/.test(thai) ? thai : GENERIC;
}

/** Server actions must never throw to the browser (it shows a blank "Application error" page): log it and return a Thai message. */
export async function guard<T extends ActionResult<object>>(fn: () => Promise<T>): Promise<T | { ok: false; error: string }> {
  try {
    return await fn();
  } catch (e) {
    console.error('server action failed:', e);
    const msg = toRpcError(e);
    // Unknown technical errors: show a short version so the cause can be reported (internal tool, trusted staff).
    const raw = e instanceof Error ? e.message : String(e);
    return { ok: false, error: msg === GENERIC && raw ? `${GENERIC} (${raw.slice(0, 160)})` : msg };
  }
}

function firstError(check: ReturnType<typeof validateOrder>): string {
  if (check.orderErrors.length) return check.orderErrors[0];
  const l = check.lines.find(x => x.errors.length)!;
  return `รายการที่ ${l.lineNo}: ${l.errors[0]}`;
}

/** Re-validates on the server, then moves the draft to "รอวางแผนยืนยันวัน". */
export async function submitOrderWith(d: WorkflowDeps, orderId: string): Promise<ActionResult> {
  try {
    const [{ fg, lines }, ctx] = await Promise.all([d.loadOrder(orderId), d.loadContext()]);
    const check = validateOrder(fg, lines, ctx);
    if (!check.ok) return { ok: false, error: firstError(check) };
    const { error } = await d.rpc('submit_order', { p_order: orderId });
    return error ? { ok: false, error: toRpcError(error) } : { ok: true, id: orderId };
  } catch (e) {
    return { ok: false, error: toRpcError(e) };
  }
}

/** Builds the frozen BOM on the server and approves: returns the new WO number. */
export async function approveOrderWith(d: WorkflowDeps, orderId: string): Promise<ActionResult<{ woNo?: string }>> {
  try {
    const [{ fg, lines, fgSpec }, ctx] = await Promise.all([d.loadOrder(orderId), d.loadContext()]);
    const check = validateOrder(fg, lines, ctx);
    if (!check.ok) return { ok: false, error: firstError(check) };
    const snapshot = buildSnapshot(fg, lines, ctx, fgSpec);
    const { data, error } = await d.rpc('approve_order', { p_order: orderId, p_snapshot: snapshot });
    return error ? { ok: false, error: toRpcError(error) } : { ok: true, id: orderId, woNo: String(data) };
  } catch (e) {
    return { ok: false, error: toRpcError(e) };
  }
}
