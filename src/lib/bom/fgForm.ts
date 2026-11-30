/** Columns of core.fg_master that the BOM admin edits (calculated columns are never stored). */
export interface FgPatch {
  width_input: string; thickness_mm: number; length: number; length_uom: 'Y' | 'M'; set_length_yd: number;
  emboss_front: string | null; emboss_back: string | null; core_spec: string | null;
  weight_min: number | null; weight_std: number | null; weight_max: number | null;
  backing_width_in: number | null; backing_thickness_mm: number | null; backing_roll_yd: number | null; backing_roll_kg: number | null;
  pf_thickness_mm: number | null; cl_thickness_mm: number | null; bk_formula_code: string | null; cl_formula_code: string | null;
  backing_sf_code: string | null; cl_sf_code: string | null; ref_customers: string[]; active: boolean;
}

const REQUIRED_NUM = ['thickness_mm', 'length', 'set_length_yd'] as const;
const OPTIONAL_NUM = ['weight_min', 'weight_std', 'weight_max', 'backing_width_in', 'backing_thickness_mm', 'backing_roll_yd',
  'backing_roll_kg', 'pf_thickness_mm', 'cl_thickness_mm'] as const;
const THICKNESS = new Set(['thickness_mm', 'backing_thickness_mm', 'pf_thickness_mm', 'cl_thickness_mm']);
// emboss and core are required: sales select FGs by these fields, so a blank one would make the FG unselectable.
const REQUIRED_TEXT = ['emboss_front', 'emboss_back', 'core_spec'] as const;
const OPTIONAL_TEXT = ['bk_formula_code', 'cl_formula_code', 'backing_sf_code', 'cl_sf_code'] as const;

/** Validates the FG edit form (Thai messages per field). Foreign-key codes are checked by the database. */
export function parseFgForm(form: Record<string, string>): { ok: true; patch: FgPatch } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const v = (k: string) => (form[k] ?? '').trim();
  const num = (k: string, required: boolean): number | null => {
    const s = v(k);
    if (s === '') { if (required) errors[k] = 'ต้องกรอก'; return null; }
    const n = Number(s);
    if (!Number.isFinite(n) || n <= 0) { errors[k] = 'ต้องเป็นตัวเลขมากกว่า 0'; return null; }
    if (THICKNESS.has(k) && n > 5) { errors[k] = 'ความหนาต้องไม่เกิน 5 มม.'; return null; }
    return n;
  };

  const patch: Record<string, unknown> = {};
  if (!v('width_input')) errors.width_input = 'ต้องกรอก'; else patch.width_input = v('width_input');
  for (const k of REQUIRED_NUM) patch[k] = num(k, true);
  for (const k of OPTIONAL_NUM) patch[k] = num(k, false);
  for (const k of REQUIRED_TEXT) { if (!v(k)) errors[k] = 'ต้องกรอก'; else patch[k] = v(k); }
  for (const k of OPTIONAL_TEXT) patch[k] = v(k) || null;
  const uom = v('length_uom');
  if (uom !== 'Y' && uom !== 'M') errors.length_uom = 'หน่วยต้องเป็น Y หรือ M'; else patch.length_uom = uom;
  patch.ref_customers = v('ref_customers').split(',').map(s => s.trim()).filter(Boolean);
  patch.active = form.active === 'on' || form.active === 'true';

  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, patch: patch as unknown as FgPatch };
}
