import { describe, expect, it } from 'vitest';
import { toThaiDate, toThaiYY } from '../thaiDate';

describe('thaiDate', () => {
  it('formats ISO date as dd/mm/BE year', () => {
    expect(toThaiDate('2026-11-17')).toBe('17/11/2569');
    expect(toThaiDate('2026-01-05')).toBe('05/01/2569');
  });

  it('gives 2-digit BE year', () => {
    expect(toThaiYY('2026-11-30')).toBe('69');
    expect(toThaiYY('2027-01-01')).toBe('70');
  });
});

import { toThaiDateTime } from '../thaiDate';
describe('toThaiDateTime', () => {
  it('uses Bangkok time for timestamps', () => {
    expect(toThaiDateTime('2026-11-30T17:30:00Z')).toBe('01/12/2569 00:30');
    expect(toThaiDateTime('2026-11-30T08:14:00+00:00')).toBe('30/11/2569 15:14');
  });
  it('date part only', () => {
    expect(toThaiDateTime('2026-11-30T17:30:00Z', { dateOnly: true })).toBe('01/12/2569');
  });
});
