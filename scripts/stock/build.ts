/** Turn matched ledger rows into Art stock item lists, opening balances and the old→new code map. Pure. */
import type { Cat, Match, NewPart, Parsed, Ref } from './match';

export interface Row { cat: Cat; oldCode: string; name: string; balance: number; lastMove: string; parsed: Parsed | null; match: Match }
export interface Item { code: string; category: string; name: string; width: string; thickness: string; unit: string; active: 'TRUE' | 'FALSE'; note: string }
export interface Txn { id: string; date: string; code: string; type: string; qty: number; note: string; user: string; createdAt: string; reason: string; docNo: string }
export interface MapRow { category: string; oldCode: string; oldName: string; newCode: string; status: string; reason: string; candidates: string; balance: number }

export const CAT_LABEL: Record<Cat, string> = { backing: 'พื้นหลังเสื่อ', pfcolor: 'พื้นพิมพ์สี', printed: 'พื้นพิมพ์ลาย', clear: 'ใสทับหน้า' };
const CATS = Object.keys(CAT_LABEL) as Cat[];
const INACTIVE_DAYS = 90;

/** Give every เสนอใหม่ row a code: each distinct new spec/colour gets the next free number (SB-102, C31 …). */
export function assignProposals(rows: Row[], ref: Ref): Row[] {
  const next: Record<NewPart['kind'], number> = { SB: 0, SC: 0, SP: 0, C: 0 };
  for (const s of ref.specs) { const [k, n] = s.code.split('-'); if (k in next) next[k as NewPart['kind']] = Math.max(next[k as NewPart['kind']], Number(n)); }
  for (const c of ref.colors) next.C = Math.max(next.C, Number(c.code.slice(1)));
  const given = new Map<string, string>();
  const codeOf = (p: string | NewPart | undefined): string | undefined => {
    if (p === undefined || typeof p === 'string') return p;
    const id = `${p.kind}|${p.key}`;
    if (!given.has(id)) {
      next[p.kind] += 1;
      given.set(id, p.kind === 'C' ? `C${String(next.C).padStart(2, '0')}` : `${p.kind}-${String(next[p.kind]).padStart(3, '0')}`);
    }
    return given.get(id);
  };
  return rows.map(r => {
    if (r.match.status !== 'เสนอใหม่') return r;
    const spec = codeOf(r.match.spec), suffix = codeOf(r.match.suffix);
    return { ...r, match: { ...r.match, code: suffix ? `${spec}/${suffix}` : spec ?? null } };
  });
}

const daysBetween = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 86_400_000;

function itemName(r: Row, ref: Ref): string {
  const [specCode, suffix] = (r.match.code ?? '').split('/');
  const spec = ref.specs.find(s => s.code === specCode);
  const head = spec?.name ?? r.name;
  if (!suffix) return head;
  if (r.cat === 'printed') return `${head} · ลาย ${suffix}`;
  const color = ref.colors.find(c => c.code === suffix)?.name ?? (typeof r.match.suffix === 'object' ? r.match.suffix.label : suffix);
  return `${head} · ${color}`;
}

export function buildOutputs(rows: Row[], ref: Ref, cutover: string, ledgerDate: Partial<Record<Cat, string>>) {
  const items = Object.fromEntries(CATS.map(c => [c, [] as Item[]])) as Record<Cat, Item[]>;
  const opening: Txn[] = [];
  const totals = Object.fromEntries(CATS.map(c => [c, { before: 0, after: 0, review: 0 }])) as Record<Cat, { before: number; after: number; review: number }>;
  const map: MapRow[] = rows.map(r => ({
    category: CAT_LABEL[r.cat], oldCode: r.oldCode, oldName: r.name, newCode: r.match.code ?? '', status: r.match.status,
    reason: r.match.reason, candidates: r.match.candidates.join(', '), balance: r.balance,
  }));

  for (const cat of CATS) {
    const mine = rows.filter(r => r.cat === cat);
    for (const r of mine) totals[cat].before += r.balance;
    const groups = new Map<string, Row[]>();
    for (const r of mine) {
      if (!r.match.code) { totals[cat].review += r.balance; continue; }
      groups.set(r.match.code, [...(groups.get(r.match.code) ?? []), r]);
    }
    for (const [code, g] of groups) {
      const qty = g.reduce((a, r) => a + r.balance, 0);
      const active = qty > 0 || g.some(r => r.lastMove && daysBetween(r.lastMove, cutover) <= INACTIVE_DAYS);
      const first = g[0];
      const proposed = g.some(r => r.match.status === 'เสนอใหม่');
      items[cat].push({
        code, category: CAT_LABEL[cat], name: itemName(first, ref),
        width: first.parsed ? String(first.parsed.width) : '', thickness: first.parsed ? String(first.parsed.thickness) : '',
        unit: 'หลา', active: active ? 'TRUE' : 'FALSE',
        note: `รหัสเดิม: ${g.map(r => r.oldCode).join(', ')}${proposed ? ' · รหัสเสนอใหม่ รอฝ่าย BOM ยืนยัน' : ''}`,
      });
      totals[cat].after += qty;
      if (qty > 0) {
        opening.push({
          id: `OPEN-${String(opening.length + 1).padStart(4, '0')}`, date: cutover, code, type: 'ยกมา', qty, note: '',
          user: 'ระบบ (ย้ายข้อมูล)', createdAt: cutover,
          reason: `ยอดคงเหลือจากไฟล์ สต๊อก${CAT_LABEL[cat]} ณ ${ledgerDate[cat] ?? cutover}`, docNo: `ยกมา-${cutover}`,
        });
      }
    }
    items[cat].sort((a, b) => a.code.localeCompare(b.code));
  }
  return { items, opening, map, totals };
}
