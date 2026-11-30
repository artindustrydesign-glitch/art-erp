import { deriveFg } from './fg';
import type { BomContext, FgSpec } from './types';

export interface DesignInfo { status: string; printColorRaw: string }
export interface ColorContext {
  designs: Map<string, DesignInfo>;
  colorAlias: Map<string, string>;
  printColorFormula: Map<string, string>;
}
export interface BkShare { formulaCode: string; share: number }
export interface WoLineInput { fg: FgSpec; designId: string; qtyRolls: number; bkOverride?: BkShare[] }
export interface LayerKg { layer: 'BK' | 'PF' | 'CL'; formulaCode: string; kg: number }
export interface WoLineBom {
  colorName: string | null;
  designStatus: string | null;
  layers: LayerKg[];
  coreQty: number;
  coreSpec: string;
  backLogo: string;
  checkStatus: string;
  ok: boolean;
}

/** Reproduces WO_รายการ columns F–R for one WO line: compound kg per layer and the check status. */
export function computeWoLineBom(input: WoLineInput, ctx: BomContext & ColorContext): WoLineBom {
  const { fg, qtyRolls, bkOverride } = input;
  const designId = input.designId.trim();
  const derived = deriveFg(fg, ctx);
  const loss = 1 + ctx.settings.lossPct;

  const design = designId ? ctx.designs.get(designId) : undefined;
  const colorName = design ? ctx.colorAlias.get(design.printColorRaw.trim()) ?? null : null;
  const pfFormula = colorName ? ctx.printColorFormula.get(colorName) ?? null : null;
  const rawPfDensity = pfFormula ? ctx.formulas.get(pfFormula)?.density ?? null : null;
  const pfDensity = rawPfDensity !== null && rawPfDensity > 0 ? rawPfDensity : null;

  const layers: LayerKg[] = [];
  const bkTotal = (derived.bkKgPerRoll ?? 0) * qtyRolls * loss;
  if (bkOverride && bkOverride.length > 0) {
    for (const s of bkOverride) layers.push({ layer: 'BK', formulaCode: s.formulaCode, kg: bkTotal * s.share });
  } else if (fg.bkFormula) {
    layers.push({ layer: 'BK', formulaCode: fg.bkFormula, kg: bkTotal });
  }
  const pfKg =
    fg.pfThicknessMm !== null && pfDensity !== null && derived.prodAreaM2 !== null
      ? fg.pfThicknessMm * pfDensity * derived.prodAreaM2 * qtyRolls * loss
      : null;
  if (pfFormula && pfKg !== null && Number.isFinite(pfKg)) layers.push({ layer: 'PF', formulaCode: pfFormula, kg: pfKg });
  if (fg.clFormula) layers.push({ layer: 'CL', formulaCode: fg.clFormula, kg: (derived.clKgPerRoll ?? 0) * qtyRolls * loss });

  const checkStatus = check();
  return {
    colorName,
    designStatus: design?.status ?? null,
    layers,
    coreQty: qtyRolls,
    coreSpec: fg.coreSpec,
    backLogo: derived.backLogo,
    checkStatus,
    ok: checkStatus === 'OK',
  };

  function check(): string {
    if (!designId) return 'รอกรอกรหัสลาย';
    if (!design || !colorName) return 'ไม่พบ ID หรือสี';
    if (design.status === 'ยกเลิก') return 'ลายถูกยกเลิก';
    if (!pfFormula) return 'ไม่พบสีพื้นพิมพ์/สูตร PF';
    if (pfKg === null || !Number.isFinite(pfKg)) return 'FG ยังไม่มีความหนาพื้นพิมพ์/ใส';
    if (bkOverride && bkOverride.length > 0 && Math.abs(bkOverride.reduce((a, s) => a + s.share, 0) - 1) > 0.0001)
      return 'สัดส่วนสูตร BK ไม่ครบ 100%';
    const missing = layers.find(l => !ctx.formulas.has(l.formulaCode));
    if (missing) return `ไม่พบสูตร ${missing.formulaCode}`;
    // Never OK while a layer would be silently 0 kg (stricter than the workbook, by design).
    if (derived.bkKgPerRoll === null) return 'ไม่มีน้ำหนักพื้นหลัง: ระบุรหัสพื้นหลัง (SF)';
    if (derived.clKgPerRoll === null) return 'FG ยังไม่มีความหนาพื้นพิมพ์/ใส';
    const empty = layers.find(l => ctx.formulas.get(l.formulaCode)!.lines.reduce((a, x) => a + x.qty, 0) <= 0);
    if (empty) return `สูตร ${empty.formulaCode} ยังไม่มีรายการวัตถุดิบ`;
    return 'OK';
  }
}
