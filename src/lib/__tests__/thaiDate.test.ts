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
