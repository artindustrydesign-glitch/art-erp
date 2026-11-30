import { expect, it } from 'vitest';
import { explodeRm } from '../explode';
import { formula } from './helpers';

const formulas = new Map([
  ['CL-01', formula('CL-01', 'CL', 1.274, [{ rmCode: 'RM-C001', qty: 100 }, { rmCode: 'RM-C002', qty: 35 }])],
  ['BK-01', formula('BK-01', 'BK', 1.75, [{ rmCode: 'RM-C001', qty: 50 }, { rmCode: 'RM-G001', qty: 50 }])],
  ['ZERO', formula('ZERO', 'PF', 1.3, [])],
]);

it('explodeRm sums across layers', () => {
  const r = explodeRm([
    { layer: 'CL', formulaCode: 'CL-01', kg: 13.5 },
    { layer: 'BK', formulaCode: 'BK-01', kg: 20 },
  ], formulas);
  expect(r).toEqual([
    { rmCode: 'RM-C001', kg: 20 },
    { rmCode: 'RM-C002', kg: 3.5 },
    { rmCode: 'RM-G001', kg: 10 },
  ]);
});

it('skips formulas with no lines or unknown codes', () => {
  expect(explodeRm([{ layer: 'PF', formulaCode: 'ZERO', kg: 5 }, { layer: 'PF', formulaCode: 'NONE', kg: 5 }], formulas)).toEqual([]);
});
