import { describe, expect, it } from 'vitest';
import { buildMasterData } from '../build';
import { fgRow, hdr, minimalSheets } from './fixtures';

describe('buildMasterData', () => {
  it('parses FG row incl. metre width and customer list', () => {
    const { data } = buildMasterData(minimalSheets([fgRow('FG-0001', { 2: 'A , B', 3: '1.5M' })]));
    expect(data.fg).toHaveLength(1);
    expect(data.fg[0]).toMatchObject({ code: 'FG-0001', widthInput: '1.5M', refCustomers: ['A', 'B'], lengthUom: 'M', backingRollKg: 910 });
    expect(data.settings).toEqual({ weightTolerance: 0.03, lossPct: 0, pfEstFormula: 'PF-01' });
    expect(data.formulas.get('CL-01')!.lines).toHaveLength(2);
  });

  it('duplicate spec reported, both kept', () => {
    const { data, issues } = buildMasterData(minimalSheets([fgRow('FG-0143'), fgRow('FG-0144')]));
    expect(data.fg.map(f => f.code)).toEqual(['FG-0143', 'FG-0144']);
    expect(issues.filter(i => i.severity === 'warn' && i.message.includes('สเปคซ้ำ'))).toHaveLength(1);
  });

  it('duplicate fg_code is error, first kept', () => {
    const { data, issues } = buildMasterData(minimalSheets([fgRow('FG-0001', { 2: 'FIRST' }), fgRow('FG-0001', { 2: 'SECOND' })]));
    expect(data.fg).toHaveLength(1);
    expect(data.fg[0].refCustomers).toEqual(['FIRST']);
    expect(issues.some(i => i.severity === 'error' && i.key === 'FG-0001')).toBe(true);
  });

  it('missing rm in formula_line is error', () => {
    const s = minimalSheets([]);
    s['สูตร_รายการ'].push(['CL-01', 'RM-X999', '', '5', '', '', '']);
    const { issues } = buildMasterData(s);
    expect(issues.some(i => i.severity === 'error' && i.key === 'CL-01|RM-X999')).toBe(true);
  });

  it('sample formula warned', () => {
    const { issues } = buildMasterData(minimalSheets([]));
    expect(issues.some(i => i.severity === 'warn' && i.key === 'CL-01' && i.message.includes('ค่าตัวอย่าง'))).toBe(true);
  });

  it('multi-valued backing becomes null numerics with backing note and a warning', () => {
    const { data, issues } = buildMasterData(minimalSheets([fgRow('FG-0180', { 16: '84/84', 17: '0.60/1.00', 18: '400/350', 19: '860/1100' })]));
    expect(data.fg[0]).toMatchObject({ backingWidthIn: null, backingThicknessMm: null, backingRollYd: null, backingRollKg: null });
    expect(data.fg[0].backingNote).toBe('กว้าง 84/84 | หนา 0.60/1.00 | ยาว 400/350 | นน. 860/1100');
    expect(issues.some(i => i.key === 'FG-0180' && i.message.includes('FG หลายชั้น'))).toBe(true);
  });

  it('guessed color alias warned; non-color alias kept without color', () => {
    const s = minimalSheets([]);
    s['สี_ชื่อเรียก'].push(['0', '', '199', 'ไม่ใช่ชื่อสี: ให้แก้ใน Design Master']);
    const { data, issues } = buildMasterData(s);
    expect(issues.filter(i => i.sheet === 'สี_ชื่อเรียก' && i.message.includes('ชื่อสีต้องยืนยัน')).map(i => i.key)).toEqual(['ครีมม', '0']);
    expect(data.colorAlias.find(a => a.aliasName === '0')!.colorName).toBeNull();
  });

  it('formula error cells (#N/A) become empty', () => {
    const s = minimalSheets([]);
    s['สี_ชื่อเรียก'].push(['#N/A', 'สีขาว', '1', '']);
    const { data, issues } = buildMasterData(s);
    expect(data.colorAlias.some(a => a.aliasName === '#N/A')).toBe(false);
    expect(issues.some(i => i.sheet === 'สี_ชื่อเรียก' && i.message.includes('#N/A'))).toBe(true);
  });

  it('blank rows skipped silently', () => {
    const { data, issues } = buildMasterData(minimalSheets([Array(42).fill(''), fgRow('FG-0001')]));
    expect(data.fg).toHaveLength(1);
    expect(issues.filter(i => i.sheet === 'FG_Master')).toHaveLength(0);
  });

  it('header drift is an error, not a crash', () => {
    const s = minimalSheets([]);
    s.RM_Master = [['code', 'name'], ['RM-1', 'x']];
    const { issues } = buildMasterData(s);
    expect(issues.some(i => i.severity === 'error' && i.sheet === 'RM_Master')).toBe(true);
  });

  it('reads real header names', () => {
    expect(hdr('FG_Master')).toHaveLength(42);
  });
});

describe('customers and designs (plan 2)', () => {
  it('customers de-duplicated case-insensitively', () => {
    const { data } = buildMasterData(minimalSheets([fgRow('FG-0001', { 2: 'S.K.J., B' }), fgRow('FG-0002', { 2: 's.k.j.', 3: '54' })]));
    expect(data.customers.map(c => c.name)).toEqual(['S.K.J.', 'B']);
  });

  it('designs imported with status, empty status kept as null', () => {
    const s = minimalSheets([]);
    s['Design_ลิงก์'] = [hdr('Design_ลิงก์'), ['A001-1', 'A001', '1', 'พร้อมใช้งาน', 'ขาว'], ['A002-1', 'A002', '1', '', '#N/A']];
    const { data } = buildMasterData(s);
    expect(data.designs).toEqual([
      { designId: 'A001-1', patternCode: 'A001', colorNo: '1', designStatus: 'พร้อมใช้งาน', printColorRaw: 'ขาว', imageFileId: null },
      { designId: 'A002-1', patternCode: 'A002', colorNo: '1', designStatus: null, printColorRaw: null, imageFileId: null },
    ]);
  });

  it('design image ids joined from Design_รูป; missing sheet is not an error', () => {
    const s = minimalSheets([]);
    s['Design_ลิงก์'] = [hdr('Design_ลิงก์'), ['A001-1', 'A001', '1', 'พร้อมใช้งาน', 'ขาว'], ['A002-1', 'A002', '1', '', '']];
    const none = buildMasterData(s);
    expect(none.data.designs.map(d => d.imageFileId)).toEqual([null, null]);
    expect(none.issues.some(i => i.sheet === 'Design_รูป')).toBe(false);
    s['Design_รูป'] = [hdr('Design_รูป'), ['A001-1', 'abc123XYZ_-'], ['A002-1', '']];
    expect(buildMasterData(s).data.designs.map(d => d.imageFileId)).toEqual(['abc123XYZ_-', null]);
    s['Design_รูป'] = [];
    expect(buildMasterData(s).issues.some(i => i.sheet === 'Design_รูป')).toBe(false);
  });

  it('duplicate or unknown design image ids are warnings, first kept', () => {
    const s = minimalSheets([]);
    s['Design_ลิงก์'] = [hdr('Design_ลิงก์'), ['A001-1', 'A001', '1', 'พร้อมใช้งาน', 'ขาว']];
    s['Design_รูป'] = [hdr('Design_รูป'), ['A001-1', 'first'], ['A001-1', 'second'], ['Z999-1', 'x']];
    const { data, issues } = buildMasterData(s);
    expect(data.designs[0].imageFileId).toBe('first');
    expect(issues.filter(i => i.sheet === 'Design_รูป' && i.severity === 'warn').map(i => i.key)).toEqual(['A001-1', 'Z999-1']);
  });

  it('design header drift is error', () => {
    const s = minimalSheets([]);
    s['Design_ลิงก์'] = [['x'], ['A001-1']];
    const { issues } = buildMasterData(s);
    expect(issues.some(i => i.severity === 'error' && i.sheet === 'Design_ลิงก์')).toBe(true);
  });
});
