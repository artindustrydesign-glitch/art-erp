import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { RawSheets } from '../csv';

const header = (sheet: string) =>
  readFileSync(join(__dirname, '../../../data/import', `${sheet}.csv`), 'utf8').split(/\r?\n/)[0];

/** Real header rows from the exported CSVs, so tests break if the export layout changes. */
export function hdr(sheet: string): string[] {
  return parseLine(header(sheet));
}

function parseLine(line: string): string[] {
  const out: string[] = []; let cur = ''; let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur); return out;
}

/** FG row with 42 columns; set by column index (A=0). */
export function fgRow(code: string, set: Record<number, string> = {}): string[] {
  const r = Array(42).fill('');
  const base: Record<number, string> = {
    0: code, 2: 'NANCHEONG', 3: '72', 5: '0.35', 6: '20', 7: 'M', 8: '22.30971128608924', 10: 'CM001', 11: '008', 12: '73*2.7*4',
    13: '17.67', 14: '18.22', 15: '18.77', 16: '76', 17: '0.32', 18: '1300', 19: '910', 22: '0.008', 24: 'BK-01', 26: 'CL-01', 27: '50',
  };
  for (const [k, v] of Object.entries({ ...base, ...set })) r[Number(k)] = v;
  return r;
}

export function minimalSheets(fgRows: string[][], extra: Partial<RawSheets> = {}): RawSheets {
  return {
    'ค่าตั้งต้น': [hdr('ค่าตั้งต้น'), ['พิกัดน้ำหนักเทียบมาตรฐาน (±)', '0.03', ''], ['เผื่อสูญเสียเพิ่มใน BOM', '0', ''],
      ['นิ้ว → เมตร', '0.0254', ''], ['หลา → เมตร', '0.9144', ''], ['สูตร PF ที่ใช้ประมาณ กก. ใน FG_Master', 'PF-01', '']],
    RM_Master: [hdr('RM_Master'), ['RM-C001', 'PVC Resin', 'Compound', 'กก.', ''], ['RM-C002', 'Plasticizer DOP', 'Compound', 'กก.', '']],
    'สูตร_หัว': [hdr('สูตร_หัว'), ['BK-01', 'BK', 'พื้นหลัง', '1.75', '100', '', ''], ['CL-01', 'CL', 'ใส', '1.274', '135', 'ตัวอย่าง: แทนด้วยสูตรจริง', ''],
      ['PF-01', 'PF', 'ขาว', '1.3', '100', '', '']],
    'สูตร_รายการ': [hdr('สูตร_รายการ'), ['CL-01', 'RM-C001', 'PVC Resin', '100', '', '', ''], ['CL-01', 'RM-C002', 'DOP', '35', '', '', ''],
      ['BK-01', 'RM-C001', 'PVC Resin', '100', '', '', ''], ['PF-01', 'RM-C001', 'PVC Resin', '100', '', '', '']],
    'สีพื้นพิมพ์': [hdr('สีพื้นพิมพ์'), ['C01', 'สีขาว', 'PF-01', '1448', '']],
    'สี_ชื่อเรียก': [hdr('สี_ชื่อเรียก'), ['ขาว', 'สีขาว', '1448', ''], ['ครีมม', 'สีขาว', '2', 'ไม่ระบุเบอร์ เดาว่า No.1: ยืนยัน']],
    SF_Master: [hdr('SF_Master')],
    FG_Master: [hdr('FG_Master'), ...fgRows],
    'เครื่องจักร': [hdr('เครื่องจักร'), ['CD1', 'CD', 'พื้นหลัง', 'WIP', 'WO', 'CD1|พื้นหลัง', 'ผลิตเข้าสต๊อก', '', 'CD1', 'พื้นหลัง']],
    ...extra,
  } as RawSheets;
}
