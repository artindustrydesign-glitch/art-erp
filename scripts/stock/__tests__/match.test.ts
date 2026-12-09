import { describe, expect, it } from 'vitest';
import { matchRow, parseOld, type Ref, type Spec } from '../match';

const spec = (code: string, type: Spec['type'], name: string, width: number, thickness: number, backPrint = ''): Spec =>
  ({ code, type, name, width, thickness, backPrint, emboss: /EM(\d{3})/.exec(name)?.[1] ?? '' });
const ref: Ref = {
  specs: [
    spec('SB-001', 'BK', 'พื้นหลังเสื่อ EM008-58x0.22x2000Y', 58, 0.22),
    spec('SB-003', 'BK', 'พื้นหลังเสื่อ EM008-58x0.22x2000YART PREMIUM', 58, 0.22, 'ART PREMIUM'),
    spec('SB-004', 'BK', 'พื้นหลังเสื่อ EM008-58x0.22x2000YMPI PREMIUM', 58, 0.22, 'MPI PREMIUM'),
    spec('SB-036', 'BK', 'พื้นหลังเสื่อ EM008-76x0.32x1300YTRIPLE A', 76, 0.32, 'TRIPLE A'),
    spec('SB-077', 'BK', 'พื้นหลังเสื่อ EM007-76x0.58x600YMADE IN THAILAND', 76, 0.58, 'MADE IN THAILAND'),
    spec('SB-078', 'BK', 'พื้นหลังเสื่อ EM007-76x0.58x600Y', 76, 0.58),
    spec('SC-007', 'CL', 'ใสทับหน้า 76in x 0.014 mm x 4000 yd', 76, 0.014),
    spec('SC-018', 'CL', 'ใสทับหน้า76inx0.008mmx8000Y', 76, 0.008),
    spec('SC-019', 'CL', 'ใสทับหน้า76inx0.014mmx4000Y', 76, 0.014),
    spec('SP-019', 'PF', 'พื้นพิมพ์ 77 in x 0.04 mm x 2000 Y', 77, 0.04),
  ],
  colors: [{ code: 'C01', name: 'สีขาว' }, { code: 'C03', name: 'สีครีมแก่ N0.3' }, { code: 'C14', name: 'ฟ้าเข้ม' }],
  designs: new Set(['A020-5', 'A020-5A', 'AM314-4', 'A001-3i']),
};
const run = (cat: Parameters<typeof parseOld>[0], code: string, name: string) => matchRow(cat, parseOld(cat, code, name), ref);

describe('parseOld', () => {
  it('reads width and thickness from the name, not the code', () => {
    expect(parseOld('backing', 'PC0858022LAP', "008(58''x0.22mm.) สีเทา พิมพ์หลัง ART PREMIUM"))
      .toMatchObject({ width: 58, thickness: 0.22, emboss: '008', backPrint: 'ART PREMIUM' });
    expect(parseOld('clear', 'PT760008TC', "TR (76''x0.008mm.) ใสทับหน้าเสื่อ สีใส")).toMatchObject({ width: 76, thickness: 0.008, colorName: 'ใส' });
    expect(parseOld('printed', 'PM58.50075TA015/4', 'หน้า TA015/4 (58.5"x0.075mm.)')).toMatchObject({ width: 58.5, thickness: 0.075 });
  });
  it('unreadable name gives null', () => {
    expect(parseOld('printed', 'PMTESTลองสี', 'PMTESTลองสี')).toBeNull();
  });
});

describe('matchRow', () => {
  it('backing: emboss + size + back print', () => {
    expect(run('backing', 'PC0858022LAP', "008(58''x0.22mm.) สีเทา พิมพ์หลัง ART PREMIUM")).toMatchObject({ code: 'SB-003', status: 'ตรง' });
    expect(run('backing', 'PC0858022L', "008(58''x0.22mm.) สีเทา")).toMatchObject({ code: 'SB-001', status: 'ตรง' });
  });
  it('backing: size exists but back print unknown → review with candidates', () => {
    const r = run('backing', 'PC0858022LX', "008(58''x0.22mm.) สีเทา พิมพ์หลัง CHANG");
    expect(r).toMatchObject({ code: null, status: 'ต้องตรวจ' });
    expect(r.candidates).toEqual(['SB-001', 'SB-003', 'SB-004']);
  });
  it('backing: hyphens and the word หลัง are not part of the back print', () => {
    expect(run('backing', 'PC0876032LT', "008(76''x0.32mm.) สีเทา พิมพ์หลัง TRIPLE-A")).toMatchObject({ code: 'SB-036', status: 'ตรง' });
    expect(parseOld('backing', 'PC0883042LMP', "008(83''x0.42mm.) สีเทา หลัง MPI PREMIUM")?.backPrint).toBe('MPI PREMIUM');
  });
  it('backing: a cut-off back print is a suggestion to confirm, not a match', () => {
    const r = run('backing', 'PC0776058LM', "007(76''x0.58mm.)สีเทา พิมพ์ MADE IN THAILAN");
    expect(r).toMatchObject({ code: null, status: 'ต้องตรวจ', candidates: ['SB-077', 'SB-078'] });
    expect(r.reason).toContain('แนะนำ SB-077');
  });
  it('backing: no spec of that size → propose new', () => {
    expect(run('backing', 'PC0184050L', "001(84''x0.50mm.) สีเทา")).toMatchObject({ status: 'เสนอใหม่' });
  });
  it('clear overlay', () => {
    expect(run('clear', 'PT760008TC', "TR (76''x0.008mm.) ใสทับหน้าเสื่อ สีใส")).toMatchObject({ code: 'SC-018', status: 'ตรง' });
    const dup = run('clear', 'PT760014TC', "TR (76''x0.014mm.) ใสทับหน้าเสื่อ สีใส");
    expect(dup).toMatchObject({ code: null, status: 'ต้องตรวจ', candidates: ['SC-007', 'SC-019'] });
    expect(run('clear', 'PT760008TG', "TR (76''x0.008mm.) ใสทับหน้าเสื่อ สีเขียว")).toMatchObject({ status: 'ต้องตรวจ' });
  });
  it('colour base: spec + colour, spelling differences normalised', () => {
    expect(run('pfcolor', 'PC770040C3M', "(77''x0.040mm.) ครีมแก่ NO.3 พื้นพิมพ์เสื่อ")).toMatchObject({ code: 'SP-019/C03', status: 'ตรง' });
    expect(run('pfcolor', 'PC770040WHM', "(77''x0.040mm.) ขาว พื้นพิมพ์เสื่อ")).toMatchObject({ code: 'SP-019/C01' });
  });
  it('colour base: base name only → review; unknown colour or spec → propose new', () => {
    expect(run('pfcolor', 'PC770040DBM1', "(77''x0.040mm.) ฟ้าเข้ม No.1 พื้นพิมพ์เสื่อ")).toMatchObject({ status: 'ต้องตรวจ', candidates: ['C14'] });
    expect(run('pfcolor', 'PC770040XX', "(77''x0.040mm.) บลอนด์ พื้นเล้าไก่")).toMatchObject({ status: 'เสนอใหม่' });
    expect(run('pfcolor', 'PC1050040WHM', "(105''x0.040mm.) ขาว พื้นพิมพ์เสื่อ")).toMatchObject({ status: 'เสนอใหม่' });
  });
  it('printed: spec + design, / becomes -, letters kept, TL prefix skipped', () => {
    expect(run('printed', 'PM770040A020/5', "หน้า A020/5 (77''x0.040mm.)")).toMatchObject({ code: 'SP-019/A020-5', status: 'ตรง' });
    expect(run('printed', 'PM770040A020/5A', "หน้า A020/5A (77''x0.040mm.)")).toMatchObject({ code: 'SP-019/A020-5A' });
    expect(run('printed', 'PM770040TAM314/4', "หน้า TL TAM314/4 (77''x0.040mm.)")).toMatchObject({ code: 'SP-019/AM314-4' });
  });
  it('printed: keeps the Design Master spelling of the design id', () => {
    expect(run('printed', 'PM770040A001/3i', "หน้า A001/3i (77''x0.040mm.)")).toMatchObject({ code: 'SP-019/A001-3i' });
  });
  it('printed: old code and name naming different designs → review', () => {
    const r = run('printed', 'PM770040A020/5A', "หน้า A020/5 (77''x0.040mm.)");
    expect(r).toMatchObject({ code: null, status: 'ต้องตรวจ' });
    expect(r.reason).toContain('รหัสเดิมกับชื่อระบุลายไม่ตรงกัน');
  });
  it('printed: design not in Design Master → review', () => {
    const r = run('printed', 'PM770040A999/1', "หน้า A999/1 (77''x0.040mm.)");
    expect(r).toMatchObject({ code: null, status: 'ต้องตรวจ' });
    expect(r.reason).toContain('ไม่พบลายใน Design Master');
  });
  it('unreadable row → review', () => {
    expect(matchRow('printed', null, ref)).toMatchObject({ code: null, status: 'ต้องตรวจ' });
  });
});
