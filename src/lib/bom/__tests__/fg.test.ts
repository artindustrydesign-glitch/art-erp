import { describe, expect, it } from 'vitest';
import { deriveFg, parseWidthM } from '../fg';
import { ctx, fg050 } from './helpers';

describe('parseWidthM', () => {
  it('width parses inches', () => expect(parseWidthM('72')).toBeCloseTo(1.8288, 6));
  it('width parses metre strings', () => {
    expect(parseWidthM('1.5M')).toBe(1.5);
    expect(parseWidthM('2.2m')).toBe(2.2);
    expect(parseWidthM('abc')).toBeNull();
  });
});

describe('deriveFg', () => {
  it('areas', () => {
    const d = deriveFg(fg050(), ctx());
    expect(Math.abs(d.setLengthM - 20.4)).toBeLessThan(0.005);
    expect(Math.abs(d.prodAreaM2! - 39.38)).toBeLessThan(0.01);
    expect(d.fgAreaM2).toBeCloseTo(1.8288 * d.setLengthM, 9);
  });

  it('backing kg/m2 from roll', () => {
    const d = deriveFg(fg050(), ctx());
    expect(Math.abs(d.backingKgM2! - 0.397)).toBeLessThan(0.0005);
    expect(Math.abs(d.bkKgPerRoll! - 15.62)).toBeLessThan(0.01);
  });

  it('missing pf thickness gives waiting status, pf kg 0', () => {
    const d = deriveFg(fg050(), ctx());
    expect(d.pfKgPerRollEst).toBe(0);
    expect(d.status).toBe('รอกรอกความหนาพื้นพิมพ์/ใส');
    expect(d.ok).toBe(false);
  });

  it('cl from thickness × density', () => {
    const d = deriveFg(fg050(), ctx());
    expect(Math.abs(d.clKgPerRoll! - 0.008 * 1.274 * 39.38)).toBeLessThan(0.01);
  });

  it('status priority: no backing weight wins', () => {
    const d = deriveFg(fg050({ backingRollKg: null }), ctx());
    expect(d.backingKgM2).toBeNull();
    expect(d.status).toBe('ไม่มีน้ำหนักพื้นหลัง: ระบุรหัสพื้นหลัง (SF)');
  });

  it('ok without codes', () => {
    const probe = deriveFg(fg050({ pfThicknessMm: 0.06 }), ctx());
    const d = deriveFg(fg050({ pfThicknessMm: 0.06, weightStd: probe.netWeightCalc! * 1.01 }), ctx());
    expect(d.status).toBe('OK (ยังไม่ผูกรหัส: พื้นหลัง ใส)');
    expect(d.ok).toBe(true);
  });

  it('over tolerance', () => {
    const probe = deriveFg(fg050({ pfThicknessMm: 0.06 }), ctx());
    const d = deriveFg(fg050({ pfThicknessMm: 0.06, weightStd: probe.netWeightCalc! * 1.2 }), ctx());
    expect(d.status).toBe('ต่างจากมาตรฐานเกินพิกัด');
  });

  it('backing and clear from SF codes; logo from backing SF', () => {
    const sf = [
      { code: 'SB-023', type: 'BK' as const, widthIn: 76, thicknessMm: 0.32, rollLengthYd: 1300, backPrint: 'MP FLOOR', weightStd: 910, speedPlan: 75 },
      { code: 'SC-018', type: 'CL' as const, widthIn: 83, thicknessMm: 0.008, rollLengthYd: 4000, backPrint: null, weightStd: 30, speedPlan: null },
    ];
    const probe = deriveFg(fg050({ pfThicknessMm: 0.06, backingSfCode: 'SB-023', clSfCode: 'SC-018' }), ctx({ sf }));
    const d = deriveFg(fg050({ pfThicknessMm: 0.06, backingSfCode: 'SB-023', clSfCode: 'SC-018', weightStd: probe.netWeightCalc! }), ctx({ sf }));
    expect(d.backLogo).toBe('MP FLOOR');
    expect(d.clKgPerRoll).toBeCloseTo((30 / (83 * 0.0254 * 4000 * 0.9144)) * d.prodAreaM2!, 9);
    expect(d.status).toBe('OK');
  });

  it('clear thickness mismatching SC spec', () => {
    const sf = [{ code: 'SC-018', type: 'CL' as const, widthIn: 83, thicknessMm: 0.016, rollLengthYd: 4000, backPrint: null, weightStd: 30, speedPlan: null }];
    const d = deriveFg(fg050({ pfThicknessMm: 0.06, clSfCode: 'SC-018' }), ctx({ sf }));
    expect(d.status).toBe('ความหนาใสไม่ตรงกับรหัส SC');
  });

  it('SC without weight', () => {
    const sf = [{ code: 'SC-018', type: 'CL' as const, widthIn: 83, thicknessMm: 0.008, rollLengthYd: 4000, backPrint: null, weightStd: null, speedPlan: null }];
    const d = deriveFg(fg050({ pfThicknessMm: 0.06, clSfCode: 'SC-018' }), ctx({ sf }));
    expect(d.status).toBe('รหัสใส (SC) ไม่มีน้ำหนักในสเปค');
  });
});

describe('zero density (final review fix)', () => {
  it('CL density 0 is treated as missing, not 0 kg', () => {
    const c = ctx();
    c.formulas.set('CL-01', { ...c.formulas.get('CL-01')!, density: 0 });
    const d = deriveFg(fg050({ pfThicknessMm: 0.06 }), c);
    expect(d.clKgPerRoll).toBeNull();
    expect(d.ok).toBe(false);
  });

  it('prodAreaM2 is null, not NaN, without backing width', () => {
    const d = deriveFg(fg050({ backingWidthIn: null }), ctx());
    expect(d.prodAreaM2).toBeNull();
  });
});
