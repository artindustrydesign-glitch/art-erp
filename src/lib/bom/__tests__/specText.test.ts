import { expect, it } from 'vitest';
import { fgSpecText } from '../specText';

it('formats spec like workbook column B', () => {
  expect(fgSpecText({ width_input: '72', thickness_mm: '0.3500', length: '20.00', length_uom: 'M', emboss_front: 'CM001', emboss_back: '008', core_spec: '73*2.0*2.5' }))
    .toBe('72x0.35x20M | CM001/008 | 73*2.0*2.5');
  expect(fgSpecText({ width_input: '1.5M', thickness_mm: 0.4, length: 24.5, length_uom: 'M', emboss_front: 'M9', emboss_back: '008', core_spec: '72*2.0*5' }))
    .toBe('1.5Mx0.40x24.5M | M9/008 | 72*2.0*5');
});

it('matches workbook column B for every FG without back logo', async () => {
  const { readCsvDir } = await import('../../../../scripts/import/csv');
  const { join } = await import('node:path');
  const rows = readCsvDir(join(__dirname, '../../../../data/import')).FG_Master.slice(1).filter(r => r[0] && !r[23]);
  const bad = rows.filter(r => fgSpecText({ width_input: r[3], thickness_mm: r[5], length: r[6], length_uom: r[7], emboss_front: r[10], emboss_back: r[11], core_spec: r[12] }) !== r[1]);
  expect(bad.map(r => `${r[0]}: ${r[1]}`)).toEqual([]);
  expect(rows.length).toBeGreaterThan(150);
});
