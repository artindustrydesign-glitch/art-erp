import type { BomSettings } from './types';

/** Thai setting names as written in the workbook sheet "ค่าตั้งต้น" and stored in core.settings. */
export const SETTING_NAMES = {
  weightTolerance: 'พิกัดน้ำหนักเทียบมาตรฐาน (±)',
  lossPct: 'เผื่อสูญเสียเพิ่มใน BOM',
  pfEstFormula: 'สูตร PF ที่ใช้ประมาณ กก. ใน FG_Master',
} as const;

/** Builds BomSettings from name/value rows. Unknown names are ignored; a missing required name throws. */
export function parseSettings(rows: { name: string; value: string | null }[]): BomSettings {
  const byName = new Map(rows.map(r => [r.name.trim(), (r.value ?? '').trim()]));
  const need = (name: string) => {
    const v = byName.get(name);
    if (v === undefined || v === '') throw new Error(`ไม่พบค่าตั้งต้น: ${name}`);
    return v;
  };
  const num = (name: string) => {
    const n = Number(need(name));
    if (!Number.isFinite(n)) throw new Error(`ค่าตั้งต้นไม่ใช่ตัวเลข: ${name}`);
    return n;
  };
  return {
    weightTolerance: num(SETTING_NAMES.weightTolerance),
    lossPct: num(SETTING_NAMES.lossPct),
    pfEstFormula: need(SETTING_NAMES.pfEstFormula),
  };
}
