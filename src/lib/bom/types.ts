export interface BomSettings { weightTolerance: number; lossPct: number; pfEstFormula: string }

export interface Formula {
  code: string;
  type: 'BK' | 'PF' | 'CL';
  density: number | null;
  lines: { rmCode: string; qty: number }[];
}

export interface SfSpec {
  code: string;
  type: 'BK' | 'PF' | 'CL';
  widthIn: number | null;
  thicknessMm: number | null;
  rollLengthYd: number | null;
  backPrint: string | null;
  weightStd: number | null;
  speedPlan: number | null;
}

export interface FgSpec {
  code: string;
  widthInput: string;
  thicknessMm: number;
  setLengthYd: number;
  coreSpec: string;
  weightStd: number | null;
  backingWidthIn: number | null;
  backingRollYd: number | null;
  backingRollKg: number | null;
  pfThicknessMm: number | null;
  clThicknessMm: number | null;
  bkFormula: string | null;
  clFormula: string | null;
  backingSfCode: string | null;
  clSfCode: string | null;
}

export interface BomContext {
  settings: BomSettings;
  formulas: Map<string, Formula>;
  sf: Map<string, SfSpec>;
}

export interface FgDerived {
  widthM: number | null;
  setLengthM: number;
  fgAreaM2: number | null;
  prodAreaM2: number | null;
  backingKgM2: number | null;
  bkKgPerRoll: number | null;
  pfKgPerRollEst: number;
  clKgPerRoll: number | null;
  compoundKgPerRoll: number | null;
  netWeightCalc: number | null;
  weightDiffPct: number | null;
  backLogo: string;
  status: string;
  ok: boolean;
}
