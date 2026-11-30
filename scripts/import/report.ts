import { deriveFg } from '../../src/lib/bom/fg';
import type { BomContext } from '../../src/lib/bom/types';
import type { ImportIssue, MasterData } from './build';

export function contextOf(data: MasterData): BomContext {
  return { settings: data.settings, formulas: data.formulas, sf: data.sf };
}

const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');

/** Thai markdown report: table counts, issues (errors first), FG status counts. */
export function renderIssuesReport(data: MasterData, issues: ImportIssue[]): string {
  const ctx = contextOf(data);
  const counts: [string, number][] = [
    ['ค่าตั้งต้น', data.settingRows.length], ['RM_Master', data.rm.length], ['สูตร_หัว', data.formulaRows.length],
    ['สูตร_รายการ', [...data.formulas.values()].reduce((a, f) => a + f.lines.length, 0)], ['สีพื้นพิมพ์', data.printColors.length],
    ['สี_ชื่อเรียก', data.colorAlias.length], ['SF_Master', data.sfRows.length], ['FG_Master', data.fg.length], ['เครื่องจักร', data.machines.length],
  ];
  const statusCount = new Map<string, string[]>();
  for (const f of data.fg) {
    const s = deriveFg(f, ctx).status;
    statusCount.set(s, [...(statusCount.get(s) ?? []), f.code]);
  }
  const errors = issues.filter(i => i.severity === 'error');
  const warns = issues.filter(i => i.severity === 'warn');
  const table = (list: ImportIssue[]) =>
    list.length === 0 ? 'ไม่มี\n' :
      '| ชีต | รายการ | รายละเอียด |\n|---|---|---|\n' + list.map(i => `| ${cell(i.sheet)} | ${cell(i.key)} | ${cell(i.message)} |`).join('\n') + '\n';

  return [
    '# รายงานการย้ายข้อมูล BOM',
    '',
    'สร้างจากไฟล์ CSV ที่ส่งออกจาก "BOM ฝ่ายผลิต" และชีต เครื่องจักร ของ "BOM และใบสั่งผลิต (WO) เสื่อน้ำมัน"',
    '',
    '## จำนวนรายการที่นำเข้า',
    '',
    '| ตาราง | จำนวน |',
    '|---|---|',
    ...counts.map(([t, n]) => `| ${t} | ${n} |`),
    '',
    '## สถานะ BOM ของ FG',
    '',
    'FG ที่สถานะไม่ขึ้นต้นด้วย OK ฝ่ายขายจะยังส่งใบสั่งผลิตขออนุมัติไม่ได้ จนกว่าผู้ดูแล BOM จะแก้ข้อมูล',
    '',
    '| สถานะ | จำนวน | รหัส FG (สูงสุด 10 รายการ) |',
    '|---|---|---|',
    ...[...statusCount.entries()].sort((a, b) => b[1].length - a[1].length)
      .map(([s, codes]) => `| ${cell(s)} | ${codes.length} | ${codes.slice(0, 10).join(', ')}${codes.length > 10 ? ' …' : ''} |`),
    '',
    `## ข้อผิดพลาด (${errors.length}) — แถวเหล่านี้ไม่ถูกนำเข้า`,
    '',
    table(errors),
    `## คำเตือน (${warns.length}) — นำเข้าแล้ว แต่ต้องตรวจ`,
    '',
    table(warns),
  ].join('\n');
}
