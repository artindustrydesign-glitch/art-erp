type Num = string | number;

/** FG spec text, same format as FG_Master column B: 72x0.35x20M | CM001/008 | 73*2.0*2.5 */
export function fgSpecText(r: {
  width_input: string; thickness_mm: Num; length: Num; length_uom: string;
  emboss_front: string | null; emboss_back: string | null; core_spec: string | null;
}): string {
  return `${r.width_input}x${Number(r.thickness_mm).toFixed(2)}x${Number(r.length)}${r.length_uom} | ${r.emboss_front ?? ''}/${r.emboss_back ?? ''} | ${r.core_spec ?? ''}`;
}
