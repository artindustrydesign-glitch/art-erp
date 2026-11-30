import { IN_TO_M, YD_TO_M } from './constants';
import { sfKgPerM2 } from './sf';
import type { BomContext, FgDerived, FgSpec } from './types';

const finite = (n: number | null | undefined): number | null =>
  n === null || n === undefined || !Number.isFinite(n) ? null : n;

/** FG_Master!E: inches when numeric, otherwise a metre string such as "1.5M". */
export function parseWidthM(widthInput: string): number | null {
  const s = widthInput.trim();
  if (s !== '' && Number.isFinite(Number(s))) return Number(s) * IN_TO_M;
  const m = s.toUpperCase().replace('M', '');
  return m !== '' && Number.isFinite(Number(m)) ? Number(m) : null;
}

/** Reproduces the calculated columns of FG_Master (E, J, X, AC–AL). */
export function deriveFg(fg: FgSpec, ctx: BomContext): FgDerived {
  // Density 0 or negative is treated as missing: it would give a silent 0 kg layer.
  const density = (code: string | null) => {
    const d = code ? ctx.formulas.get(code)?.density ?? null : null;
    return d !== null && d > 0 ? d : null;
  };
  const backingSf = fg.backingSfCode ? ctx.sf.get(fg.backingSfCode) : undefined;
  const clSf = fg.clSfCode ? ctx.sf.get(fg.clSfCode) : undefined;

  const widthM = parseWidthM(fg.widthInput);
  const setLengthM = fg.setLengthYd * YD_TO_M;
  const fgAreaM2 = widthM === null ? null : widthM * setLengthM;
  const backingWidthM = fg.backingWidthIn === null ? null : fg.backingWidthIn * IN_TO_M;
  const prodAreaM2 = backingWidthM === null ? null : backingWidthM * setLengthM;

  const backingKgM2 = finite(
    fg.backingSfCode
      ? (backingSf ? sfKgPerM2(backingSf) : null)
      : fg.backingRollKg !== null && fg.backingRollYd !== null && backingWidthM !== null
        ? fg.backingRollKg / (backingWidthM * fg.backingRollYd * YD_TO_M)
        : null,
  );
  const bkKgPerRoll = finite(backingKgM2 === null || prodAreaM2 === null ? null : backingKgM2 * prodAreaM2);

  const pfDensity = density(ctx.settings.pfEstFormula);
  const pfKgPerRollEst =
    fg.pfThicknessMm === null || pfDensity === null || prodAreaM2 === null ? 0 : finite(fg.pfThicknessMm * pfDensity * prodAreaM2) ?? 0;

  let clKgPerRoll: number | null;
  if (fg.clSfCode) {
    const kgM2 = clSf ? sfKgPerM2(clSf) : null;
    clKgPerRoll = finite(kgM2 === null || prodAreaM2 === null ? null : kgM2 * prodAreaM2);
  } else {
    const d = density(fg.clFormula);
    clKgPerRoll = finite(fg.clThicknessMm === null || d === null || prodAreaM2 === null ? null : fg.clThicknessMm * d * prodAreaM2);
  }

  const compoundKgPerRoll =
    bkKgPerRoll === null || clKgPerRoll === null ? null : bkKgPerRoll + pfKgPerRollEst + clKgPerRoll;
  const netWeightCalc = finite(
    compoundKgPerRoll === null || widthM === null || backingWidthM === null ? null : (compoundKgPerRoll * widthM) / backingWidthM,
  );
  const weightDiffPct = finite(netWeightCalc === null || !fg.weightStd ? null : netWeightCalc / fg.weightStd - 1);
  const backLogo = backingSf?.backPrint ?? '';

  const status = specStatus();
  return {
    widthM, setLengthM, fgAreaM2, prodAreaM2, backingKgM2, bkKgPerRoll, pfKgPerRollEst, clKgPerRoll,
    compoundKgPerRoll, netWeightCalc, weightDiffPct, backLogo, status, ok: status.startsWith('OK'),
  };

  function specStatus(): string {
    if (backingKgM2 === null) return 'ไม่มีน้ำหนักพื้นหลัง: ระบุรหัสพื้นหลัง (SF)';
    if (fg.clSfCode && !clKgPerRoll) return 'รหัสใส (SC) ไม่มีน้ำหนักในสเปค';
    if (fg.pfThicknessMm === null || (fg.clThicknessMm === null && !fg.clSfCode)) return 'รอกรอกความหนาพื้นพิมพ์/ใส';
    if (fg.clSfCode && fg.clThicknessMm !== null && Math.abs(fg.clThicknessMm - (clSf?.thicknessMm ?? 0)) > 0.0005)
      return 'ความหนาใสไม่ตรงกับรหัส SC';
    if (weightDiffPct === null || Math.abs(weightDiffPct) > ctx.settings.weightTolerance) return 'ต่างจากมาตรฐานเกินพิกัด';
    if (!fg.backingSfCode || !fg.clSfCode)
      return `OK (ยังไม่ผูกรหัส: ${!fg.backingSfCode ? 'พื้นหลัง ' : ''}${!fg.clSfCode ? 'ใส' : ''})`;
    return 'OK';
  }
}
