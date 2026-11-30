import { describe, expect, it } from 'vitest';
import { matchFg, normalizeCustomer, specOptions, type FgCatalogItem } from '../matchFg';

const item = (code: string, o: Partial<FgCatalogItem>): FgCatalogItem => ({
  code, refCustomers: [], widthInput: '72', thicknessMm: 0.35, length: 20, lengthUom: 'M', embossFront: 'CM001', embossBack: '008',
  coreSpec: '73*2.0*2.5', active: true, ...o,
});
const items = [
  item('FG-0050', { refCustomers: ['NANCHEONG'], coreSpec: '73*2.7*4' }),
  item('FG-0051', { refCustomers: ['NEWBELL'] }),
  item('FG-0143', { refCustomers: ['SUBHASH'], widthInput: '1.5M', thicknessMm: 0.62, length: 30, embossFront: 'M12(FMT1)', embossBack: '009 ชมพู', coreSpec: '61*2.0*5' }),
  item('FG-0144', { refCustomers: ['SUBHASH'], widthInput: '1.5M', thicknessMm: 0.62, length: 30, embossFront: 'M12(FMT1)', embossBack: '009 ชมพู', coreSpec: '61*2.0*5' }),
  item('FG-0062', { refCustomers: ['NANCHEONG'], thicknessMm: 0.4, embossBack: '007', coreSpec: '73*3.0*3' }),
  item('FG-0999', { active: false, thicknessMm: 0.5 }),
];
const full = { widthInput: '72', thicknessMm: 0.35, length: 20, lengthUom: 'M' as const, embossFront: 'CM001', embossBack: '008', coreSpec: '73*2.7*4' };

describe('matchFg', () => {
  it('matches FG-0050 for NANCHEONG 72x0.35x20M CM001/008 73*2.7*4', () => {
    expect(matchFg(items, full, 'NANCHEONG')).toEqual({ kind: 'one', code: 'FG-0050' });
  });

  it('compares text case-insensitively and trimmed, numbers numerically', () => {
    expect(matchFg(items, { ...full, embossFront: ' cm001 ', thicknessMm: 0.3500000001 })).toEqual({ kind: 'one', code: 'FG-0050' });
  });

  it('FG-0143 and FG-0144 give many', () => {
    const r = matchFg(items, { widthInput: '1.5M', thicknessMm: 0.62, length: 30, lengthUom: 'M', embossFront: 'M12(FMT1)', embossBack: '009 ชมพู', coreSpec: '61*2.0*5' });
    expect(r).toEqual({ kind: 'many', codes: ['FG-0143', 'FG-0144'] });
  });

  it('unknown spec gives none', () => {
    expect(matchFg(items, { ...full, coreSpec: '99*9*9' })).toEqual({ kind: 'none' });
  });

  it('inactive FG ignored', () => {
    expect(matchFg(items, { ...full, thicknessMm: 0.5, coreSpec: '73*2.0*2.5' })).toEqual({ kind: 'none' });
  });
});

describe('specOptions', () => {
  it('specOptions thickness for width 72 lists customer values first', () => {
    expect(specOptions(items, { widthInput: '72' }, 'thicknessMm', 'NANCHEONG')).toEqual([
      { value: '0.35', usedByCustomer: true },
      { value: '0.4', usedByCustomer: true },
    ]);
    expect(specOptions(items, { widthInput: '72', thicknessMm: 0.35 }, 'coreSpec', 'NEWBELL')).toEqual([
      { value: '73*2.0*2.5', usedByCustomer: true },
      { value: '73*2.7*4', usedByCustomer: false },
    ]);
  });
});

it('normalizeCustomer', () => {
  expect(normalizeCustomer('Mr. Milly , AHMED')).toBe('MR.MILLY,AHMED');
  expect(normalizeCustomer('  nan   cheong ')).toBe('NAN CHEONG');
});

it('every real FG is found by its own spec', async () => {
  const { join } = await import('node:path');
  const { readCsvDir } = await import('../../../../scripts/import/csv');
  const { buildMasterData } = await import('../../../../scripts/import/build');
  const { data } = buildMasterData(readCsvDir(join(__dirname, '../../../../data/import')));
  const cat: FgCatalogItem[] = data.fg.map(f => ({ ...f, embossFront: f.embossFront, embossBack: f.embossBack, active: true }));
  const missing = cat.filter(f => {
    const r = matchFg(cat, { widthInput: f.widthInput, thicknessMm: f.thicknessMm, length: f.length, lengthUom: f.lengthUom,
      embossFront: f.embossFront ?? '', embossBack: f.embossBack ?? '', coreSpec: f.coreSpec }, f.refCustomers[0]);
    return r.kind === 'none' || (r.kind === 'one' && r.code !== f.code) || (r.kind === 'many' && !r.codes.includes(f.code));
  });
  expect(missing.map(f => f.code)).toEqual([]);
  const pi2047 = matchFg(cat, { widthInput: '72', thicknessMm: 0.35, length: 20, lengthUom: 'M', embossFront: 'CM001', embossBack: '008', coreSpec: '73*2.7*4' }, 'NANCHEONG');
  expect(pi2047).toEqual({ kind: 'one', code: 'FG-0050' });
});
