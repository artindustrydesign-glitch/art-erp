import { join } from 'node:path';
import { expect, it } from 'vitest';
import expected from '../__fixtures__/fg_expected.json';
import { buildMasterData } from '../../../../scripts/import/build';
import { readCsvDir } from '../../../../scripts/import/csv';
import { contextOf } from '../../../../scripts/import/report';
import { deriveFg } from '../fg';

/** FG codes whose workbook values are themselves errors; the engine is not compared on them. */
const KNOWN_WORKBOOK_ERRORS: Record<string, string> = Object.fromEntries(
  ['FG-0143', 'FG-0144', 'FG-0179', 'FG-0180', 'FG-0181', 'FG-0182'].map(c => [c, 'multi-layer backing (e.g. 84/84): workbook coerces the text to 0 and outputs 0 kg / -100%; engine returns null and the same status']),
);

it('every FG matches workbook', () => {
  const { data } = buildMasterData(readCsvDir(join(__dirname, '../../../../data/import')));
  const ctx = contextOf(data);
  const exp = expected as Record<string, { AF: number | null; AG: number | null; AH: number | null; AI: number | null; AJ: number | null; AK: number | null; AL: string }>;
  const mismatches: string[] = [];
  const near = (a: number | null, b: number | null, tol: number) => (a === null && b === null) || (a !== null && b !== null && Math.abs(a - b) <= tol);

  expect(data.fg).toHaveLength(Object.keys(exp).length);
  for (const fg of data.fg) {
    const e = exp[fg.code];
    const d = deriveFg(fg, ctx);
    if (KNOWN_WORKBOOK_ERRORS[fg.code]) {
      if (d.status !== e.AL) mismatches.push(`${fg.code} status: engine="${d.status}" workbook="${e.AL}"`);
      continue;
    }
    const checks: [string, number | null, number | null, number][] = [
      ['AF bk', d.bkKgPerRoll, e.AF, 0.01], ['AG pf', d.pfKgPerRollEst, e.AG ?? 0, 0.01], ['AH cl', d.clKgPerRoll, e.AH, 0.01],
      ['AI compound', d.compoundKgPerRoll, e.AI, 0.01], ['AJ net', d.netWeightCalc, e.AJ, 0.01], ['AK diff', d.weightDiffPct, e.AK, 0.001],
    ];
    for (const [name, got, want, tol] of checks) if (!near(got, want, tol)) mismatches.push(`${fg.code} ${name}: engine=${got} workbook=${want}`);
    if (d.status !== e.AL) mismatches.push(`${fg.code} status: engine="${d.status}" workbook="${e.AL}"`);
  }
  expect(mismatches, mismatches.slice(0, 30).join('\n')).toEqual([]);
});
