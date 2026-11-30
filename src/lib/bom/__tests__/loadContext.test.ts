import { expect, it } from 'vitest';
import { fgSpecFromRow, loadBomContext } from '../loadContext';

const settings = [
  { setting_name: 'พิกัดน้ำหนักเทียบมาตรฐาน (±)', setting_value: '0.03' },
  { setting_name: 'เผื่อสูญเสียเพิ่มใน BOM', setting_value: '0' },
  { setting_name: 'สูตร PF ที่ใช้ประมาณ กก. ใน FG_Master', setting_value: 'PF-01' },
  { setting_name: 'นิ้ว → เมตร', setting_value: '0.0254' },
];
const formulas = [{ formula_code: 'CL-01', formula_type: 'CL', density: '1.274' }];
const formulaLines = [
  { formula_code: 'CL-01', rm_code: 'RM-C001', qty: '100' },
  { formula_code: 'CL-01', rm_code: 'RM-C002', qty: '35' },
];
const sf = [{ sf_code: 'SB-001', sf_type: 'BK', width_in: '58', thickness_mm: '0.22', roll_length_yd: '2000', back_print: null, weight_std: '630', speed_plan: '75' }];

it('loadBomContext groups formula lines and reads settings by Thai names', () => {
  const ctx = loadBomContext({ settings, formulas, formulaLines, sf });
  expect(ctx.settings).toEqual({ weightTolerance: 0.03, lossPct: 0, pfEstFormula: 'PF-01' });
  expect(ctx.formulas.get('CL-01')!.lines).toEqual([{ rmCode: 'RM-C001', qty: 100 }, { rmCode: 'RM-C002', qty: 35 }]);
  expect(ctx.formulas.get('CL-01')!.density).toBe(1.274);
  expect(ctx.sf.get('SB-001')).toMatchObject({ widthIn: 58, weightStd: 630, backPrint: null });
});

it('missing required setting throws with the Thai name', () => {
  expect(() => loadBomContext({ settings: settings.slice(1), formulas, formulaLines, sf })).toThrow('พิกัดน้ำหนักเทียบมาตรฐาน (±)');
});

it('fgSpecFromRow converts pg numeric strings and nulls', () => {
  const s = fgSpecFromRow({
    fg_code: 'FG-0050', width_input: '72', thickness_mm: '0.3500', set_length_yd: '22.30971128', core_spec: '73*2.7*4',
    weight_std: '18.220', backing_width_in: '76.000', backing_roll_yd: '1300.00', backing_roll_kg: '910.000',
    pf_thickness_mm: null, cl_thickness_mm: '0.0080', bk_formula_code: 'BK-01', cl_formula_code: 'CL-01', backing_sf_code: null, cl_sf_code: null,
  });
  expect(s).toMatchObject({ code: 'FG-0050', thicknessMm: 0.35, backingWidthIn: 76, pfThicknessMm: null, clThicknessMm: 0.008, backingSfCode: null });
});
