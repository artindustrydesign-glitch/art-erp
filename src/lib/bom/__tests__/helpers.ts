import type { BomContext, FgSpec, Formula, SfSpec } from '../types';

export function fg050(overrides: Partial<FgSpec> = {}): FgSpec {
  return {
    code: 'FG-0050', widthInput: '72', thicknessMm: 0.35, setLengthYd: 22.30971128608924, coreSpec: '73*2.7*4',
    weightStd: 18.22, backingWidthIn: 76, backingRollYd: 1300, backingRollKg: 910,
    pfThicknessMm: null, clThicknessMm: 0.008, bkFormula: 'BK-01', clFormula: 'CL-01',
    backingSfCode: null, clSfCode: null,
    ...overrides,
  };
}

export function formula(code: string, type: Formula['type'], density: number | null, lines: Formula['lines'] = []): Formula {
  return { code, type, density, lines };
}

export function ctx(extra: { formulas?: Formula[]; sf?: SfSpec[] } = {}): BomContext {
  const formulas = [
    formula('BK-01', 'BK', 1.75),
    formula('CL-01', 'CL', 1.274, [{ rmCode: 'RM-C001', qty: 100 }, { rmCode: 'RM-C002', qty: 35 }]),
    formula('PF-01', 'PF', 1.3),
    ...(extra.formulas ?? []),
  ];
  return {
    settings: { weightTolerance: 0.03, lossPct: 0, pfEstFormula: 'PF-01' },
    formulas: new Map(formulas.map(f => [f.code, f])),
    sf: new Map((extra.sf ?? []).map(s => [s.code, s])),
  };
}
