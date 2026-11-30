import { describe, expect, it } from 'vitest';
import { deriveFg } from '../fg';
import { computeWoLineBom, type ColorContext } from '../woLine';
import { ctx, fg050, formula } from './helpers';

const fg = fg050({ pfThicknessMm: 0.06 });
const L = [{ rmCode: 'RM-C001', qty: 100 }];
const base = ctx({ formulas: [formula('BK-01', 'BK', 1.75, L), formula('PF-02', 'PF', 1.3, L), formula('BK-02', 'BK', 1.7, L)] });
const colors = (over: Partial<ColorContext> = {}): ColorContext => ({
  designs: new Map([
    ['A001-5', { status: 'พร้อมใช้งาน', printColorRaw: ' สีเหลืองส้ม ' }],
    ['X999-1', { status: 'พร้อมใช้งาน', printColorRaw: 'สีประหลาด' }],
    ['C100-1', { status: 'ยกเลิก', printColorRaw: 'สีเหลืองส้ม' }],
  ]),
  colorAlias: new Map([['สีเหลืองส้ม', 'สีเหลืองส้ม']]),
  printColorFormula: new Map([['สีเหลืองส้ม', 'PF-02']]),
  ...over,
});
const full = { ...base, ...colors() };
const d = deriveFg(fg, base);

describe('computeWoLineBom', () => {
  it('trims color name', () => {
    const r = computeWoLineBom({ fg, designId: 'A001-5', qtyRolls: 12 }, full);
    expect(r.colorName).toBe('สีเหลืองส้ม');
    expect(r.checkStatus).toBe('OK');
    expect(r.ok).toBe(true);
  });

  it('layer kg', () => {
    const r = computeWoLineBom({ fg, designId: 'A001-5', qtyRolls: 12 }, full);
    const kg = (l: string) => r.layers.filter(x => x.layer === l).reduce((a, x) => a + x.kg, 0);
    expect(kg('BK')).toBeCloseTo(d.bkKgPerRoll! * 12, 9);
    expect(kg('PF')).toBeCloseTo(0.06 * 1.3 * d.prodAreaM2! * 12, 9);
    expect(kg('CL')).toBeCloseTo(d.clKgPerRoll! * 12, 9);
    expect(r.layers.find(x => x.layer === 'PF')!.formulaCode).toBe('PF-02');
    expect(r.coreQty).toBe(12);
    expect(r.coreSpec).toBe('73*2.7*4');
  });

  it('loss setting multiplies every layer', () => {
    const lossCtx = { ...full, settings: { ...full.settings, lossPct: 0.05 } };
    const r0 = computeWoLineBom({ fg, designId: 'A001-5', qtyRolls: 10 }, full);
    const r1 = computeWoLineBom({ fg, designId: 'A001-5', qtyRolls: 10 }, lossCtx);
    r1.layers.forEach((l, i) => expect(l.kg).toBeCloseTo(r0.layers[i].kg * 1.05, 9));
  });

  it('empty design id', () => {
    expect(computeWoLineBom({ fg, designId: '', qtyRolls: 1 }, full).checkStatus).toBe('รอกรอกรหัสลาย');
  });

  it('unknown alias', () => {
    expect(computeWoLineBom({ fg, designId: 'X999-1', qtyRolls: 1 }, full).checkStatus).toBe('ไม่พบ ID หรือสี');
    expect(computeWoLineBom({ fg, designId: 'NOPE', qtyRolls: 1 }, full).checkStatus).toBe('ไม่พบ ID หรือสี');
  });

  it('cancelled design', () => {
    expect(computeWoLineBom({ fg, designId: 'C100-1', qtyRolls: 1 }, full).checkStatus).toBe('ลายถูกยกเลิก');
  });

  it('color without PF formula', () => {
    const r = computeWoLineBom({ fg, designId: 'A001-5', qtyRolls: 1 }, { ...base, ...colors({ printColorFormula: new Map() }) });
    expect(r.checkStatus).toBe('ไม่พบสีพื้นพิมพ์/สูตร PF');
  });

  it('FG without pf thickness', () => {
    const r = computeWoLineBom({ fg: fg050(), designId: 'A001-5', qtyRolls: 1 }, full);
    expect(r.checkStatus).toBe('FG ยังไม่มีความหนาพื้นพิมพ์/ใส');
  });

  it('bk override shares must sum to 1', () => {
    const bad = computeWoLineBom({ fg, designId: 'A001-5', qtyRolls: 10, bkOverride: [{ formulaCode: 'BK-01', share: 0.6 }, { formulaCode: 'BK-02', share: 0.3 }] }, full);
    expect(bad.checkStatus).toBe('สัดส่วนสูตร BK ไม่ครบ 100%');
    const good = computeWoLineBom({ fg, designId: 'A001-5', qtyRolls: 10, bkOverride: [{ formulaCode: 'BK-01', share: 0.6 }, { formulaCode: 'BK-02', share: 0.4 }] }, full);
    const bk = good.layers.filter(l => l.layer === 'BK');
    expect(bk.map(l => l.formulaCode)).toEqual(['BK-01', 'BK-02']);
    expect(bk[0].kg / bk[1].kg).toBeCloseTo(1.5, 9);
    expect(good.checkStatus).toBe('OK');
  });

  it('unknown formula is a check failure', () => {
    const r = computeWoLineBom({ fg: { ...fg, clFormula: 'CL-99' }, designId: 'A001-5', qtyRolls: 1 }, full);
    expect(r.checkStatus).toBe('ไม่พบสูตร CL-99');
    expect(r.ok).toBe(false);
  });
});

describe('never OK with a silently empty layer (final review fix)', () => {
  it('no backing weight blocks the line', () => {
    const r = computeWoLineBom({ fg: { ...fg, backingRollKg: null }, designId: 'A001-5', qtyRolls: 10 }, full);
    expect(r.checkStatus).toBe('ไม่มีน้ำหนักพื้นหลัง: ระบุรหัสพื้นหลัง (SF)');
    expect(r.ok).toBe(false);
  });

  it('no clear thickness and no SC blocks the line', () => {
    const r = computeWoLineBom({ fg: { ...fg, clThicknessMm: null }, designId: 'A001-5', qtyRolls: 10 }, full);
    expect(r.checkStatus).toBe('FG ยังไม่มีความหนาพื้นพิมพ์/ใส');
  });

  it('PF density 0 counts as missing', () => {
    const zero = { ...full, formulas: new Map(full.formulas).set('PF-02', formula('PF-02', 'PF', 0)) };
    expect(computeWoLineBom({ fg, designId: 'A001-5', qtyRolls: 10 }, zero).checkStatus).toBe('FG ยังไม่มีความหนาพื้นพิมพ์/ใส');
  });

  it('formula without RM lines blocks the line', () => {
    const noLines = { ...full, formulas: new Map(full.formulas).set('PF-02', formula('PF-02', 'PF', 1.3, [])) };
    const r = computeWoLineBom({ fg, designId: 'A001-5', qtyRolls: 10 }, noLines);
    expect(r.checkStatus).toBe('สูตร PF-02 ยังไม่มีรายการวัตถุดิบ');
    expect(r.ok).toBe(false);
  });
});
