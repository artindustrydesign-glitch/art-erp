import { deriveFg } from '../bom/fg';
import { explodeRm } from '../bom/explode';
import type { BomContext, BomSettings, FgSpec } from '../bom/types';
import { computeWoLineBom, type ColorContext, type LayerKg, type WoLineBom } from '../bom/woLine';
import type { OrderLineInput } from './types';
import { validateOrder } from './validate';

export interface FrozenFgSpec { specText: string; weightMin: number | null; weightStd: number | null; weightMax: number | null }

export interface WoSnapshot {
  version: 1;
  fgCode: string;
  fgSpec?: FrozenFgSpec;
  fgStatus: string;
  settings: BomSettings;
  lines: { lineNo: number; designId: string; customerCode: string; rollsOrdered: number; bom: WoLineBom }[];
  layerTotals: LayerKg[];
  rmTotals: { rmCode: string; kg: number }[];
  coreQty: number;
}

/** Frozen BOM of an order at approval time. Throws (Thai message) when the order is not valid. */
export function buildSnapshot(fg: FgSpec, lines: OrderLineInput[], ctx: BomContext & ColorContext, fgSpec?: FrozenFgSpec): WoSnapshot {
  const check = validateOrder(fg, lines, ctx);
  if (!check.ok) {
    const first = check.orderErrors[0] ?? check.lines.find(l => l.errors.length)!.errors[0];
    throw new Error(first);
  }
  const snapLines = lines.map(l => ({
    lineNo: l.lineNo, designId: l.designId.trim(), customerCode: l.customerCode.trim(), rollsOrdered: l.rollsOrdered,
    bom: computeWoLineBom({ fg, designId: l.designId, qtyRolls: l.rollsOrdered }, ctx),
  }));
  const allLayers = snapLines.flatMap(l => l.bom.layers);
  const totals = new Map<string, LayerKg>();
  for (const l of allLayers) {
    const k = `${l.layer}|${l.formulaCode}`;
    const t = totals.get(k);
    totals.set(k, t ? { ...t, kg: t.kg + l.kg } : { ...l });
  }
  return {
    version: 1,
    fgCode: fg.code,
    ...(fgSpec ? { fgSpec } : {}),
    fgStatus: deriveFg(fg, ctx).status,
    settings: ctx.settings,
    lines: snapLines,
    layerTotals: [...totals.values()],
    rmTotals: explodeRm(allLayers, ctx.formulas),
    coreQty: snapLines.reduce((a, l) => a + l.rollsOrdered, 0),
  };
}
