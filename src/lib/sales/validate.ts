import { deriveFg } from '../bom/fg';
import type { BomContext, FgSpec } from '../bom/types';
import { computeWoLineBom, type ColorContext } from '../bom/woLine';
import type { LineCheck, OrderCheck, OrderLineInput } from './types';

const READY = 'พร้อมใช้งาน';
const CANCELLED = 'ยกเลิก';

/** Checks a production order before it may be submitted or approved. Errors block; warnings only inform. */
export function validateOrder(fg: FgSpec, lines: OrderLineInput[], ctx: BomContext & ColorContext): OrderCheck {
  const orderErrors: string[] = [];
  const fgDerived = deriveFg(fg, ctx);
  if (!fgDerived.ok) orderErrors.push(`FG ยังคำนวณ BOM ไม่ได้: ${fgDerived.status}`);
  if (lines.length === 0) orderErrors.push('ต้องมีอย่างน้อย 1 ลาย');

  const firstSeen = new Map<string, number>();
  let totalRolls = 0;
  const checks: LineCheck[] = lines.map(l => {
    const errors: string[] = [];
    const warnings: string[] = [];
    const key = l.designId.trim().toLowerCase();
    const validRolls = Number.isInteger(l.rollsOrdered) && l.rollsOrdered > 0;
    if (!validRolls) errors.push('จำนวนม้วนต้องเป็นจำนวนเต็มมากกว่า 0');
    const dup = firstSeen.get(key);
    if (dup !== undefined) errors.push(`ลายซ้ำกับรายการที่ ${dup}`);
    else if (key) firstSeen.set(key, l.lineNo);

    const bom = computeWoLineBom({ fg, designId: l.designId, qtyRolls: validRolls ? l.rollsOrdered : 1 }, ctx);
    if (bom.checkStatus !== 'OK') errors.push(bom.checkStatus);
    const status = bom.designStatus;
    if (status !== null && status !== READY && status !== CANCELLED) warnings.push(`สถานะลาย: ${status || 'ไม่ระบุ'}`);
    if (validRolls && errors.length === 0) totalRolls += l.rollsOrdered;
    return { lineNo: l.lineNo, errors, warnings };
  });

  const ok = orderErrors.length === 0 && checks.every(c => c.errors.length === 0);
  return { ok, orderErrors, lines: checks, totalRolls };
}
