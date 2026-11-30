import { parseSettings } from '../../src/lib/bom/settings';
import type { BomSettings, FgSpec, Formula, SfSpec } from '../../src/lib/bom/types';
import type { RawSheets } from './csv';

export interface ImportIssue { severity: 'error' | 'warn'; sheet: string; key: string; message: string }

export interface RmRow { rmCode: string; rmName: string; rmGroup: string | null; uom: string; note: string | null }
export interface FormulaRow { code: string; type: Formula['type']; name: string | null; density: number | null; note: string | null }
export interface PrintColorRow { colorCode: string; colorName: string; formulaCode: string | null; note: string | null }
export interface AliasRow { aliasName: string; colorName: string | null; note: string | null }
export interface SfRow extends SfSpec {
  partName: string | null; emboss: string | null; otherLengthYd: number | null; coreType: string | null;
  weightMin: number | null; weightMax: number | null; note: string | null;
}
export interface FgRow extends FgSpec {
  refCustomers: string[]; length: number; lengthUom: 'Y' | 'M'; embossFront: string | null; embossBack: string | null;
  weightMin: number | null; weightMax: number | null; backingThicknessMm: number | null; backingNote: string | null;
  refQcNo: number | null;
}
export interface DesignRow { designId: string; patternCode: string | null; colorNo: string | null; designStatus: string | null; printColorRaw: string | null; imageFileId: string | null }
export interface MachineRow { machineCode: string; machineGroup: string; product: string; productType: 'WIP' | 'FG'; woPrefix: string | null; note: string | null }

export interface MasterData {
  settings: BomSettings;
  settingRows: { name: string; value: string; note: string | null }[];
  rm: RmRow[];
  formulaRows: FormulaRow[];
  formulas: Map<string, Formula>;
  printColors: PrintColorRow[];
  colorAlias: AliasRow[];
  sf: Map<string, SfSpec>;
  sfRows: SfRow[];
  fg: FgRow[];
  machines: MachineRow[];
  customers: { name: string }[];
  designs: DesignRow[];
}

/** Expected header text at fixed column positions. A mismatch means the workbook layout changed. */
const HEADERS: Record<string, [number, string][]> = {
  'ค่าตั้งต้น': [[0, 'รายการ'], [1, 'ค่า']],
  RM_Master: [[0, 'รหัส RM'], [1, 'ชื่อวัตถุดิบ'], [2, 'กลุ่ม'], [3, 'หน่วย'], [4, 'หมายเหตุ']],
  'สูตร_หัว': [[0, 'รหัสสูตร'], [1, 'ชนิด'], [2, 'ชื่อสูตร'], [3, 'ความหนาแน่น (g/cm³)'], [5, 'หมายเหตุ']],
  'สูตร_รายการ': [[0, 'รหัสสูตร'], [1, 'รหัส RM'], [3, 'ปริมาณ (PHR หรือ กก./Batch)']],
  'สีพื้นพิมพ์': [[0, 'รหัสสี'], [1, 'ชื่อสีพื้นพิมพ์ (ตามสูตร ART_69)'], [2, 'สูตร PF'], [4, 'หมายเหตุ']],
  'สี_ชื่อเรียก': [[0, 'ชื่อใน Design Master'], [1, 'ชื่อสีมาตรฐาน'], [3, 'หมายเหตุ']],
  SF_Master: [[0, 'รหัส SF'], [1, 'ชนิด'], [4, 'กว้าง (นิ้ว)'], [5, 'หนา (มม.)'], [6, 'ยาว/ม้วน (หลา)'], [8, 'สกรีนหลัง'], [11, 'นน. STD (กก.)'], [13, 'Speed (ม./นาที)'], [16, 'หมายเหตุ']],
  FG_Master: [[0, 'รหัส FG'], [2, 'ลูกค้า (อ้างอิง SD-QC-01)'], [3, 'หน้ากว้าง (นิ้ว หรือ M)'], [8, 'ยาวตั้ง (หลา)'], [16, 'พื้นหลัง กว้าง (นิ้ว)'],
    [19, 'นน.พื้นหลัง/ม้วน ART (กก.)'], [20, 'พื้นพิมพ์ หนา (มม.)'], [22, 'ใสทับหน้า หนา (มม.)'], [24, 'สูตร BK'], [26, 'สูตร CL'],
    [27, 'ลำดับใน SD-QC-01'], [38, 'รหัสพื้นหลัง (SF)'], [40, 'รหัสใสทับหน้า (SC)']],
  'Design_ลิงก์': [[0, 'ID'], [1, 'ลาย'], [2, 'สี'], [3, 'สถานะ'], [4, 'สีพื้นพิมพ์']],
  'Design_รูป': [[0, 'ID'], [1, 'File_ID']],
  'เครื่องจักร': [[0, 'เครื่อง'], [1, 'กลุ่ม'], [2, 'สิ่งที่ผลิต'], [3, 'ประเภท'], [4, 'ตัวนำหน้าเลข WO'], [6, 'หมายเหตุ']],
};

const ERROR_CELL = /^#(N\/A|REF!|VALUE!|DIV\/0!|NAME\?|NUM!|NULL!|ERROR!)/;

export function buildMasterData(raw: RawSheets): { data: MasterData; issues: ImportIssue[] } {
  const issues: ImportIssue[] = [];
  const issue = (severity: ImportIssue['severity'], sheet: string, key: string, message: string) =>
    issues.push({ severity, sheet, key, message });

  /** Data rows of a sheet (header verified, blank rows dropped, error cells blanked and reported). */
  function rows(sheet: string): string[][] {
    const all = raw[sheet];
    if (!all || all.length === 0) {
      issue('error', sheet, '-', 'ไม่พบชีตนี้ในไฟล์ที่ส่งออก');
      return [];
    }
    const head = all[0];
    const bad = HEADERS[sheet].filter(([i, text]) => (head[i] ?? '').trim() !== text);
    if (bad.length) {
      issue('error', sheet, '-', `หัวคอลัมน์ไม่ตรงกับที่คาดไว้: ${bad.map(([i, t]) => `คอลัมน์ ${i + 1} ควรเป็น "${t}"`).join(', ')}`);
      return [];
    }
    return all.slice(1)
      .filter(r => r.some(c => (c ?? '').trim() !== ''))
      .map(r => r.map(c => {
        const v = (c ?? '').trim();
        if (ERROR_CELL.test(v)) {
          issue('warn', sheet, r[0] || '-', `เซลล์มีค่า error ของสูตร (${v}) ระบบถือเป็นค่าว่าง`);
          return '';
        }
        return v;
      }));
  }

  const txt = (v: string | undefined) => (v === undefined || v === '' ? null : v);
  const num = (v: string | undefined) => (v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

  // Settings
  const settingRows = rows('ค่าตั้งต้น').map(r => ({ name: r[0], value: r[1] ?? '', note: txt(r[2]) }));
  let settings: BomSettings = { weightTolerance: 0.03, lossPct: 0, pfEstFormula: 'PF-01' };
  try {
    settings = parseSettings(settingRows.map(s => ({ name: s.name, value: s.value })));
  } catch (e) {
    issue('error', 'ค่าตั้งต้น', '-', (e as Error).message);
  }

  // RM
  const rm: RmRow[] = [];
  for (const r of rows('RM_Master')) {
    if (rm.some(x => x.rmCode === r[0])) { issue('error', 'RM_Master', r[0], 'รหัส RM ซ้ำ ใช้แถวแรก'); continue; }
    rm.push({ rmCode: r[0], rmName: r[1], rmGroup: txt(r[2]), uom: r[3], note: txt(r[4]) });
  }
  const rmCodes = new Set(rm.map(x => x.rmCode));

  // Formulas
  const formulaRows: FormulaRow[] = [];
  for (const r of rows('สูตร_หัว')) {
    if (formulaRows.some(x => x.code === r[0])) { issue('error', 'สูตร_หัว', r[0], 'รหัสสูตรซ้ำ ใช้แถวแรก'); continue; }
    if (!['BK', 'PF', 'CL'].includes(r[1])) { issue('error', 'สูตร_หัว', r[0], `ชนิดสูตรไม่ถูกต้อง: ${r[1]}`); continue; }
    formulaRows.push({ code: r[0], type: r[1] as Formula['type'], name: txt(r[2]), density: num(r[3]), note: txt(r[5]) });
    if ((r[5] ?? '').includes('ตัวอย่าง')) issue('warn', 'สูตร_หัว', r[0], 'สูตรยังเป็นค่าตัวอย่าง ต้องใส่สูตรจริงก่อนใช้งาน');
    if (num(r[3]) === null) issue('warn', 'สูตร_หัว', r[0], 'ไม่มีความหนาแน่น คำนวณ กก. จากความหนาไม่ได้');
  }
  const formulas = new Map<string, Formula>(formulaRows.map(f => [f.code, { code: f.code, type: f.type, density: f.density, lines: [] }]));
  for (const r of rows('สูตร_รายการ')) {
    const key = `${r[0]}|${r[1]}`;
    const f = formulas.get(r[0]);
    if (!f) { issue('error', 'สูตร_รายการ', key, `ไม่พบรหัสสูตร ${r[0]} ใน สูตร_หัว`); continue; }
    if (!rmCodes.has(r[1])) { issue('error', 'สูตร_รายการ', key, `ไม่พบรหัส RM ${r[1]} ใน RM_Master`); continue; }
    const qty = num(r[3]);
    if (qty === null || qty < 0) { issue('error', 'สูตร_รายการ', key, 'ปริมาณไม่ใช่ตัวเลข'); continue; }
    if (f.lines.some(l => l.rmCode === r[1])) { issue('error', 'สูตร_รายการ', key, 'วัตถุดิบซ้ำในสูตรเดียวกัน ใช้แถวแรก'); continue; }
    f.lines.push({ rmCode: r[1], qty });
  }

  // Print colours & aliases
  const printColors: PrintColorRow[] = [];
  for (const r of rows('สีพื้นพิมพ์')) {
    const formulaCode = txt(r[2]);
    if (formulaCode && !formulas.has(formulaCode)) issue('error', 'สีพื้นพิมพ์', r[0], `ไม่พบสูตร ${formulaCode}`);
    printColors.push({ colorCode: r[0], colorName: r[1], formulaCode: formulaCode && formulas.has(formulaCode) ? formulaCode : null, note: txt(r[4]) });
  }
  const colorNames = new Set(printColors.map(c => c.colorName));
  const colorAlias: AliasRow[] = [];
  for (const r of rows('สี_ชื่อเรียก')) {
    if (!r[0]) continue;
    if (colorAlias.some(a => a.aliasName === r[0])) { issue('error', 'สี_ชื่อเรียก', r[0], 'ชื่อซ้ำ ใช้แถวแรก'); continue; }
    let colorName = txt(r[1]);
    if (colorName && !colorNames.has(colorName)) { issue('error', 'สี_ชื่อเรียก', r[0], `ไม่พบสีมาตรฐาน "${colorName}"`); colorName = null; }
    const note = txt(r[3]);
    if (note && (note.includes('เดา') || note.startsWith('ไม่มีใน 30 สี') || note.startsWith('ไม่ใช่ชื่อสี')))
      issue('warn', 'สี_ชื่อเรียก', r[0], `ชื่อสีต้องยืนยัน: ${note}`);
    colorAlias.push({ aliasName: r[0], colorName, note });
  }

  // SF
  const sfRows: SfRow[] = [];
  for (const r of rows('SF_Master')) {
    if (sfRows.some(x => x.code === r[0])) { issue('error', 'SF_Master', r[0], 'รหัส SF ซ้ำ ใช้แถวแรก'); continue; }
    if (!['BK', 'PF', 'CL'].includes(r[1])) { issue('error', 'SF_Master', r[0], `ชนิดไม่ถูกต้อง: ${r[1]}`); continue; }
    sfRows.push({
      code: r[0], type: r[1] as SfSpec['type'], partName: txt(r[2]), emboss: txt(r[3]), widthIn: num(r[4]), thicknessMm: num(r[5]),
      rollLengthYd: num(r[6]), otherLengthYd: num(r[7]), backPrint: txt(r[8]), coreType: txt(r[9]), weightMin: num(r[10]),
      weightStd: num(r[11]), weightMax: num(r[12]), speedPlan: num(r[13]), note: txt(r[16]),
    });
  }
  const sf = new Map<string, SfSpec>(sfRows.map(s => [s.code, s]));

  // FG
  const fg: FgRow[] = [];
  for (const r of rows('FG_Master')) {
    const code = r[0];
    if (fg.some(x => x.code === code)) { issue('error', 'FG_Master', code, 'รหัส FG ซ้ำ ใช้แถวแรก'); continue; }
    const uom = r[7];
    if (uom !== 'Y' && uom !== 'M') { issue('error', 'FG_Master', code, `หน่วยความยาวต้องเป็น Y หรือ M (พบ "${uom}")`); continue; }
    const thickness = num(r[5]);
    const setLen = num(r[8]);
    if (thickness === null || setLen === null || num(r[6]) === null || !r[3]) {
      issue('error', 'FG_Master', code, 'สเปคหลักไม่ครบ (หน้ากว้าง/หนา/ยาว/ยาวตั้ง)');
      continue;
    }
    const backingRaw = [r[16], r[17], r[18], r[19]];
    const multi = backingRaw.some(v => (v ?? '').includes('/'));
    if (multi) issue('warn', 'FG_Master', code, 'FG หลายชั้น คำนวณอัตโนมัติไม่ได้ ผู้ดูแล BOM ต้องกำหนดรหัสพื้นหลังเอง');
    const fk = (v: string | undefined, set: { has(k: string): boolean }, what: string) => {
      const t = txt(v);
      if (t && !set.has(t)) { issue('error', 'FG_Master', code, `ไม่พบ${what} ${t}`); return null; }
      return t;
    };
    fg.push({
      code,
      refCustomers: (r[2] ?? '').split(',').map(s => s.trim()).filter(Boolean),
      widthInput: r[3], thicknessMm: thickness, length: num(r[6])!, lengthUom: uom, setLengthYd: setLen,
      embossFront: txt(r[10]), embossBack: txt(r[11]), coreSpec: r[12] ?? '',
      weightMin: num(r[13]), weightStd: num(r[14]), weightMax: num(r[15]),
      backingWidthIn: multi ? null : num(r[16]), backingThicknessMm: multi ? null : num(r[17]),
      backingRollYd: multi ? null : num(r[18]), backingRollKg: multi ? null : num(r[19]),
      backingNote: multi ? `กว้าง ${r[16]} | หนา ${r[17]} | ยาว ${r[18]} | นน. ${r[19]}` : null,
      pfThicknessMm: num(r[20]), clThicknessMm: num(r[22]),
      bkFormula: fk(r[24], formulas, 'สูตร BK'), clFormula: fk(r[26], formulas, 'สูตร CL'),
      refQcNo: num(r[27]),
      backingSfCode: fk(r[38], sf, 'รหัสพื้นหลัง'), clSfCode: fk(r[40], sf, 'รหัสใส'),
    });
  }
  const specKey = (f: FgRow) =>
    [f.widthInput, f.thicknessMm, f.length, f.lengthUom, f.embossFront, f.embossBack, f.coreSpec, f.backingSfCode ?? ''].join('|');
  const seen = new Map<string, string>();
  for (const f of fg) {
    const k = specKey(f);
    const first = seen.get(k);
    if (first) issue('warn', 'FG_Master', f.code, `สเปคซ้ำกับ ${first} ฝ่ายขายจะต้องเลือกเองว่าใช้รหัสไหน`);
    else seen.set(k, f.code);
  }

  // Machines
  const machines: MachineRow[] = [];
  for (const r of rows('เครื่องจักร')) {
    if (!r[0] || !r[2]) continue;
    if (r[3] !== 'WIP' && r[3] !== 'FG') { issue('error', 'เครื่องจักร', r[0], `ประเภทต้องเป็น WIP หรือ FG (พบ "${r[3]}")`); continue; }
    machines.push({ machineCode: r[0], machineGroup: r[1], product: r[2], productType: r[3], woPrefix: txt(r[4]), note: txt(r[6]) });
  }

  // Customers: distinct names referenced by FG, case-insensitive, first spelling wins.
  const customers: { name: string }[] = [];
  const seenCustomer = new Set<string>();
  for (const f of fg) for (const name of f.refCustomers) {
    const k = name.toLowerCase();
    if (!seenCustomer.has(k)) { seenCustomer.add(k); customers.push({ name }); }
  }

  // Designs (Design Master snapshot). Image file ids come from Design Master columns ID + File_ID (optional sheet).
  const imageIds = new Map<string, string>();
  for (const r of raw['Design_รูป']?.length ? rows('Design_รูป') : []) {
    if (!r[0] || !r[1]) continue;
    if (imageIds.has(r[0])) { issue('warn', 'Design_รูป', r[0], 'รหัสลายซ้ำในไฟล์รูป ใช้แถวแรก'); continue; }
    imageIds.set(r[0], r[1]);
  }
  const designs: DesignRow[] = [];
  const seenDesign = new Set<string>();
  for (const r of raw['Design_ลิงก์'] ? rows('Design_ลิงก์') : []) {
    if (!r[0]) continue;
    if (seenDesign.has(r[0])) { issue('error', 'Design_ลิงก์', r[0], 'รหัสลายซ้ำ ใช้แถวแรก'); continue; }
    seenDesign.add(r[0]);
    designs.push({ designId: r[0], patternCode: txt(r[1]), colorNo: txt(r[2]), designStatus: txt(r[3]), printColorRaw: txt(r[4]), imageFileId: imageIds.get(r[0]) ?? null });
  }
  for (const id of imageIds.keys()) if (!seenDesign.has(id)) issue('warn', 'Design_รูป', id, 'มีรูปแต่ไม่พบรหัสลายนี้ใน Design_ลิงก์');

  return {
    data: { settings, settingRows, rm, formulaRows, formulas, printColors, colorAlias, sf, sfRows, fg, machines, customers, designs },
    issues,
  };
}
