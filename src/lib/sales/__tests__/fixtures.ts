import { deriveFg } from '../../bom/fg';
import type { BomContext, FgSpec } from '../../bom/types';
import type { ColorContext } from '../../bom/woLine';

const L = [{ rmCode: 'RM-C001', qty: 100 }, { rmCode: 'RM-C002', qty: 35 }];
const baseFg: FgSpec = {
  code: 'FG-0050', widthInput: '72', thicknessMm: 0.35, setLengthYd: 22.30971128608924, coreSpec: '73*2.7*4',
  weightStd: null, backingWidthIn: 76, backingRollYd: 1300, backingRollKg: 910,
  pfThicknessMm: 0.06, clThicknessMm: 0.008, bkFormula: 'BK-01', clFormula: 'CL-01', backingSfCode: null, clSfCode: null,
};
/** FG whose standard weight equals the computed weight, so its BOM status is OK. */
export const okFg: FgSpec = { ...baseFg, weightStd: deriveFg(baseFg, ctx()).netWeightCalc };

export function ctx(): BomContext & ColorContext {
  const f = (code: string, type: 'BK' | 'PF' | 'CL', density: number) => [code, { code, type, density, lines: L }] as const;
  return {
    settings: { weightTolerance: 0.03, lossPct: 0, pfEstFormula: 'PF-01' },
    formulas: new Map([f('BK-01', 'BK', 1.75), f('CL-01', 'CL', 1.274), f('PF-01', 'PF', 1.3)]),
    sf: new Map(),
    designs: new Map([
      ['A020-5', { status: 'พร้อมใช้งาน', printColorRaw: 'ขาว' }],
      ['A224-5', { status: 'พร้อมใช้งาน', printColorRaw: 'ขาว' }],
      ['B100-1', { status: 'มีตำหนิ รอส่งซ่อม', printColorRaw: 'ขาว' }],
      ['B200-1', { status: '', printColorRaw: 'ขาว' }],
      ['C300-1', { status: 'ยกเลิก', printColorRaw: 'ขาว' }],
    ]),
    colorAlias: new Map([['ขาว', 'สีขาว']]),
    printColorFormula: new Map([['สีขาว', 'PF-01']]),
  };
}
export const line = (lineNo: number, designId: string, rollsOrdered: number, customerCode = '') => ({ lineNo, designId, rollsOrdered, customerCode });
