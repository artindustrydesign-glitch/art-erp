import { expect, it } from 'vitest';
import { sfKgPerM2 } from '../sf';

const base = { code: 'SB-X', type: 'BK' as const, widthIn: 76, thicknessMm: 0.32, rollLengthYd: 1300, backPrint: null, weightStd: 910, speedPlan: 75 };

it('sf kg/m2 = weight / (width m × length m)', () => {
  expect(sfKgPerM2(base)).toBeCloseTo(910 / (76 * 0.0254 * 1300 * 0.9144), 9);
});

it('sfKgPerM2 zero weight → null', () => {
  expect(sfKgPerM2({ ...base, weightStd: 0 })).toBeNull();
  expect(sfKgPerM2({ ...base, weightStd: null })).toBeNull();
});
