export interface FgCatalogItem {
  code: string; refCustomers: string[]; widthInput: string; thicknessMm: number; length: number; lengthUom: 'Y' | 'M';
  embossFront: string | null; embossBack: string | null; coreSpec: string; active: boolean;
  weightMin?: number | null; weightStd?: number | null; weightMax?: number | null;
}
export interface SpecCriteria {
  widthInput?: string; thicknessMm?: number; length?: number; lengthUom?: 'Y' | 'M';
  embossFront?: string; embossBack?: string; coreSpec?: string;
}
export type SpecField = keyof SpecCriteria;

const NUMERIC: SpecField[] = ['thicknessMm', 'length'];
const norm = (v: string | null | undefined) => (v ?? '').trim().toUpperCase();

/** Customer name key: trimmed, single spaces, upper-case, no spaces around "." and ",". */
export function normalizeCustomer(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toUpperCase().replace(/\s*([.,])\s*/g, '$1');
}

function fieldEquals(item: FgCatalogItem, field: SpecField, want: string | number): boolean {
  const got = item[field];
  if (NUMERIC.includes(field)) return Math.abs(Number(got) - Number(want)) < 1e-6;
  return norm(got as string | null) === norm(String(want));
}

function matches(item: FgCatalogItem, c: SpecCriteria): boolean {
  return item.active && (Object.keys(c) as SpecField[]).every(f => c[f] === undefined || fieldEquals(item, f, c[f]!));
}

const usedBy = (item: FgCatalogItem, customer?: string) =>
  !!customer && item.refCustomers.some(r => normalizeCustomer(r) === normalizeCustomer(customer));

/** Distinct values of `field` among active FGs matching `c`; the customer's own values first, then sorted. */
export function specOptions(items: FgCatalogItem[], c: SpecCriteria, field: SpecField, customer?: string):
  { value: string; usedByCustomer: boolean }[] {
  const byValue = new Map<string, { value: string; usedByCustomer: boolean; key: string }>();
  for (const it of items) {
    if (!matches(it, { ...c, [field]: undefined })) continue;
    const raw = it[field];
    if (raw === null || raw === undefined || raw === '') continue;
    const value = String(raw).trim();
    const key = NUMERIC.includes(field) ? String(Number(value)) : norm(value);
    const prev = byValue.get(key);
    byValue.set(key, { value: prev?.value ?? value, key, usedByCustomer: (prev?.usedByCustomer ?? false) || usedBy(it, customer) });
  }
  const cmp = (a: string, b: string) => (NUMERIC.includes(field) ? Number(a) - Number(b) : a.localeCompare(b, 'th'));
  return [...byValue.values()]
    .sort((a, b) => Number(b.usedByCustomer) - Number(a.usedByCustomer) || cmp(a.value, b.value))
    .map(({ value, usedByCustomer }) => ({ value, usedByCustomer }));
}

/** Auto-selects the FG for a full spec. Several identical specs → "many", the customer's own listed first. */
export function matchFg(items: FgCatalogItem[], c: Required<SpecCriteria>, customer?: string):
  { kind: 'one'; code: string } | { kind: 'many'; codes: string[] } | { kind: 'none' } {
  const hits = items.filter(it => matches(it, c));
  if (hits.length === 0) return { kind: 'none' };
  if (hits.length === 1) return { kind: 'one', code: hits[0].code };
  const ordered = [...hits].sort((a, b) => Number(usedBy(b, customer)) - Number(usedBy(a, customer)) || a.code.localeCompare(b.code));
  return { kind: 'many', codes: ordered.map(h => h.code) };
}

const kgText = (n: number) => n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Standard roll weight range for the sales FG box (weights are not formula data, so sales may see them). */
export function fgWeightsText(w: { weightMin?: number | null; weightStd?: number | null; weightMax?: number | null }): string {
  if (w.weightMin == null || w.weightMax == null) return 'ยังไม่มีน้ำหนักมาตรฐาน';
  return `นน./ม้วน ${kgText(w.weightMin)} – ${kgText(w.weightMax)} กก.${w.weightStd != null ? ` (เฉลี่ย ${kgText(w.weightStd)})` : ''}`;
}
