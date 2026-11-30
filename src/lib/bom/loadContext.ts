import { parseSettings } from './settings';
import type { BomContext, FgSpec, Formula, SfSpec } from './types';

type Num = string | number | null;
const n = (v: Num): number | null => (v === null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

export interface BomRows {
  settings: { setting_name: string; setting_value: string | null }[];
  formulas: { formula_code: string; formula_type: string; density: Num }[];
  formulaLines: { formula_code: string; rm_code: string; qty: Num }[];
  sf: { sf_code: string; sf_type: string; width_in: Num; thickness_mm: Num; roll_length_yd: Num; back_print: string | null; weight_std: Num; speed_plan: Num }[];
}

/** Builds the engine context from core.* query results (Postgres numerics arrive as strings). */
export function loadBomContext(rows: BomRows): BomContext {
  const formulas = new Map<string, Formula>(
    rows.formulas.map(f => [f.formula_code, { code: f.formula_code, type: f.formula_type as Formula['type'], density: n(f.density), lines: [] }]),
  );
  for (const l of rows.formulaLines) formulas.get(l.formula_code)?.lines.push({ rmCode: l.rm_code, qty: n(l.qty) ?? 0 });
  const sf = new Map<string, SfSpec>(rows.sf.map(s => [s.sf_code, {
    code: s.sf_code, type: s.sf_type as SfSpec['type'], widthIn: n(s.width_in), thicknessMm: n(s.thickness_mm),
    rollLengthYd: n(s.roll_length_yd), backPrint: s.back_print, weightStd: n(s.weight_std), speedPlan: n(s.speed_plan),
  }]));
  return {
    settings: parseSettings(rows.settings.map(s => ({ name: s.setting_name, value: s.setting_value }))),
    formulas,
    sf,
  };
}

export interface FgDbRow {
  fg_code: string; width_input: string; thickness_mm: Num; set_length_yd: Num; core_spec: string | null; weight_std: Num;
  backing_width_in: Num; backing_roll_yd: Num; backing_roll_kg: Num; pf_thickness_mm: Num; cl_thickness_mm: Num;
  bk_formula_code: string | null; cl_formula_code: string | null; backing_sf_code: string | null; cl_sf_code: string | null;
}

export function fgSpecFromRow(r: FgDbRow): FgSpec {
  return {
    code: r.fg_code, widthInput: r.width_input, thicknessMm: n(r.thickness_mm) ?? 0, setLengthYd: n(r.set_length_yd) ?? 0,
    coreSpec: r.core_spec ?? '', weightStd: n(r.weight_std), backingWidthIn: n(r.backing_width_in), backingRollYd: n(r.backing_roll_yd),
    backingRollKg: n(r.backing_roll_kg), pfThicknessMm: n(r.pf_thickness_mm), clThicknessMm: n(r.cl_thickness_mm),
    bkFormula: r.bk_formula_code, clFormula: r.cl_formula_code, backingSfCode: r.backing_sf_code, clSfCode: r.cl_sf_code,
  };
}
