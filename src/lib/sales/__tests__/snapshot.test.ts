import { expect, it } from 'vitest';
import { buildSnapshot } from '../snapshot';
import { computeWoLineBom } from '../../bom/woLine';
import { explodeRm } from '../../bom/explode';
import { ctx, line, okFg } from './fixtures';

it('snapshot totals equal sum of lines', () => {
  const c = ctx();
  const lines = [line(1, 'A020-5', 108, 'X1'), line(2, 'A224-5', 112)];
  const s = buildSnapshot(okFg, lines, c);
  const per = lines.map(l => computeWoLineBom({ fg: okFg, designId: l.designId, qtyRolls: l.rollsOrdered }, c));
  const bk = per.flatMap(p => p.layers).filter(l => l.layer === 'BK').reduce((a, l) => a + l.kg, 0);
  expect(s.version).toBe(1);
  expect(s.fgCode).toBe('FG-0050');
  expect(s.lines.map(l => [l.lineNo, l.designId, l.customerCode, l.rollsOrdered])).toEqual([[1, 'A020-5', 'X1', 108], [2, 'A224-5', '', 112]]);
  expect(s.layerTotals.find(l => l.layer === 'BK')!.kg).toBeCloseTo(bk, 9);
  expect(s.rmTotals).toEqual(explodeRm(per.flatMap(p => p.layers), c.formulas));
  expect(s.coreQty).toBe(220);
  expect(s.fgStatus).toBe('OK (ยังไม่ผูกรหัส: พื้นหลัง ใส)');
});

it('buildSnapshot throws on invalid order', () => {
  expect(() => buildSnapshot(okFg, [line(1, 'C300-1', 5)], ctx())).toThrow('ลายถูกยกเลิก');
});

it('snapshot carries the frozen FG spec text', () => {
  const s = buildSnapshot(okFg, [line(1, 'A020-5', 1)], ctx(), { specText: '72x0.35x20M | CM001/008 | 73*2.7*4', weightMin: 1, weightStd: 2, weightMax: 3 });
  expect(s.fgSpec).toEqual({ specText: '72x0.35x20M | CM001/008 | 73*2.7*4', weightMin: 1, weightStd: 2, weightMax: 3 });
});
