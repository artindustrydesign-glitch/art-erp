import type { Formula } from './types';
import type { LayerKg } from './woLine';

/** Splits compound kg into raw-material kg by each formula's qty ratios, summed per RM and sorted by code. */
export function explodeRm(layers: LayerKg[], formulas: Map<string, Formula>): { rmCode: string; kg: number }[] {
  const totals = new Map<string, number>();
  for (const layer of layers) {
    const f = formulas.get(layer.formulaCode);
    if (!f) continue;
    const sum = f.lines.reduce((a, l) => a + l.qty, 0);
    if (sum <= 0) continue;
    for (const l of f.lines) totals.set(l.rmCode, (totals.get(l.rmCode) ?? 0) + (layer.kg * l.qty) / sum);
  }
  return [...totals.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([rmCode, kg]) => ({ rmCode, kg }));
}
