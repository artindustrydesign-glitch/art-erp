import { describe, expect, it } from 'vitest';
import { parseFgForm } from '../fgForm';

const base = {
  width_input: '72', thickness_mm: '0.35', length: '20', length_uom: 'M', set_length_yd: '22.31', emboss_front: 'CM001', emboss_back: '008',
  core_spec: '73*2.7*4', weight_min: '17.67', weight_std: '18.22', weight_max: '18.77', backing_width_in: '76', backing_thickness_mm: '0.32',
  backing_roll_yd: '1300', backing_roll_kg: '910', pf_thickness_mm: '', cl_thickness_mm: '0.008', bk_formula_code: 'BK-01', cl_formula_code: 'CL-01',
  backing_sf_code: '', cl_sf_code: '', ref_customers: 'NANCHEONG, NEW BELL', active: 'on',
};

describe('parseFgForm', () => {
  it('accepts blank optional fields as null', () => {
    const r = parseFgForm(base);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.patch).toMatchObject({ pf_thickness_mm: null, backing_sf_code: null, cl_sf_code: null, thickness_mm: 0.35, active: true, ref_customers: ['NANCHEONG', 'NEW BELL'] });
  });

  it('keeps width like 1.5M as text', () => {
    const r = parseFgForm({ ...base, width_input: ' 1.5M ' });
    expect(r.ok && r.patch.width_input).toBe('1.5M');
  });

  it('rejects negative thickness with Thai message', () => {
    const r = parseFgForm({ ...base, pf_thickness_mm: '-0.06' });
    expect(r).toEqual({ ok: false, errors: { pf_thickness_mm: 'ต้องเป็นตัวเลขมากกว่า 0' } });
  });

  it('rejects absurd thickness and bad unit', () => {
    const r = parseFgForm({ ...base, cl_thickness_mm: '8', length_uom: 'X' });
    expect(r).toEqual({ ok: false, errors: { cl_thickness_mm: 'ความหนาต้องไม่เกิน 5 มม.', length_uom: 'หน่วยต้องเป็น Y หรือ M' } });
  });

  it('required spec fields', () => {
    const r = parseFgForm({ ...base, thickness_mm: '', width_input: '' });
    expect(r).toEqual({ ok: false, errors: { thickness_mm: 'ต้องกรอก', width_input: 'ต้องกรอก' } });
  });

  it('unchecked active becomes false', () => {
    const r = parseFgForm({ ...base, active: '' });
    expect(r.ok && r.patch.active).toBe(false);
  });
});

it('emboss and core are required so every FG stays selectable by sales', () => {
  const r = parseFgForm({ ...base, emboss_front: '', core_spec: ' ' });
  expect(r).toEqual({ ok: false, errors: { emboss_front: 'ต้องกรอก', core_spec: 'ต้องกรอก' } });
});
