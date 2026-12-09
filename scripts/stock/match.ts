/** Map rows of the old stock ledgers to BOM codes. Pure: no I/O. */

export type Cat = 'backing' | 'pfcolor' | 'printed' | 'clear';
export type Status = 'ตรง' | 'เสนอใหม่' | 'ต้องตรวจ';

export interface Spec { code: string; type: 'BK' | 'PF' | 'CL'; name: string; width: number; thickness: number; backPrint: string; emboss: string }
export interface Ref { specs: Spec[]; colors: { code: string; name: string }[]; designs: Set<string> }

export interface Parsed { width: number; thickness: number; emboss?: string; backPrint?: string; colorName?: string; design?: string; codeDesign?: string }

/** A spec or colour the BOM does not have yet; run.ts numbers these (SB-102…, C31…). */
export interface NewPart { kind: 'SB' | 'SC' | 'SP' | 'C'; key: string; label: string }

export interface Match {
  code: string | null;
  status: Status;
  reason: string;
  candidates: string[];
  /** For เสนอใหม่: the known spec code (or a NewPart) and the known suffix (or a NewPart). */
  spec?: string | NewPart;
  suffix?: string | NewPart;
}

const SIZE = /(\d+(?:\.\d+)?)\s*(?:''|"|”|นิ้ว)\s*[xX×]\s*(\d*\.?\d+)\s*mm\.?\s*\)?/;
const CAT_TYPE: Record<Cat, Spec['type']> = { backing: 'BK', pfcolor: 'PF', printed: 'PF', clear: 'CL' };
const PREFIX: Record<Spec['type'], NewPart['kind']> = { BK: 'SB', PF: 'SP', CL: 'SC' };

const fmt = (n: number) => String(Number(n.toFixed(3)));
/** Compare text loosely: no สี, spaces or dots; N0 = NO; upper case. */
export const norm = (s: string) => s.replace(/สี/g, '').replace(/[\s.\-]/g, '').toUpperCase().replace(/N0/g, 'NO');
const base = (s: string) => norm(s).replace(/NO\d+$/, '');

export function parseOld(cat: Cat, _oldCode: string, name: string): Parsed | null {
  const m = SIZE.exec(name);
  if (!m) return null;
  const p: Parsed = { width: Number(m[1]), thickness: Number(m[2]) };
  const tail = name.slice(m.index + m[0].length).trim();
  if (cat === 'backing') {
    p.emboss = /^\s*(\d{3})/.exec(name)?.[1] ?? '';
    // "สีเทา พิมพ์หลัง ART PREMIUM" → "ART PREMIUM"
    p.backPrint = tail.replace(/^สี\S*\s*/, '').replace(/^(พิมพ์หลัง|พื้นหลัง|พิมพ์|หลัง)\s*/, '').trim();
  } else if (cat === 'pfcolor') {
    p.colorName = tail.split(/\s*พื้น/)[0].trim();
  } else if (cat === 'printed') {
    const words = name.slice(0, m.index).replace(/[(\s]+$/, '').split(/\s+/).filter(w => w && w !== 'หน้า' && w !== 'TL');
    p.design = words.at(-1)?.replace(/\//g, '-');
    // PM + width/thickness digits (+ T for TL) + design: "PM770040A020/5" → A020-5
    p.codeDesign = /^PM[\d.]+T?(.+)$/.exec(_oldCode)?.[1]?.replace(/\//g, '-');
  } else {
    p.colorName = /สี(\S+)/.exec(tail)?.[1] ?? '';
  }
  return p;
}

const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;

function sizeSpecs(type: Spec['type'], p: Parsed, ref: Ref): Spec[] {
  return ref.specs.filter(s => s.type === type && near(s.width, p.width, 0.01) && near(s.thickness, p.thickness, 0.0005));
}

function newSpec(type: Spec['type'], p: Parsed, extra = ''): NewPart {
  const key = `${fmt(p.width)}x${fmt(p.thickness)}${extra ? `|${extra}` : ''}`;
  return { kind: PREFIX[type], key, label: `${fmt(p.width)}"×${fmt(p.thickness)}มม.${extra ? ` ${extra}` : ''}` };
}

const review = (reason: string, candidates: string[] = []): Match => ({ code: null, status: 'ต้องตรวจ', reason, candidates });

/** Resolve the colour part of a colour base. */
function colorPart(name: string, ref: Ref): { code?: string; review?: Match; part?: NewPart } {
  const exact = ref.colors.filter(c => norm(c.name) === norm(name));
  if (exact.length === 1) return { code: exact[0].code };
  const loose = ref.colors.filter(c => base(c.name) === base(name));
  if (loose.length) return { review: review(`สี "${name}" ใกล้เคียง ${loose.map(c => `${c.code} ${c.name}`).join(', ')} — ยืนยันว่าเป็นสีเดียวกัน`, loose.map(c => c.code)) };
  return { part: { kind: 'C', key: norm(name), label: name } };
}

const indexes = new WeakMap<Set<string>, Map<string, string>>();
/** Design ids by upper case, keeping Design Master's own spelling (A001-3i). */
function designIndex(ref: Ref): Map<string, string> {
  let m = indexes.get(ref.designs);
  if (!m) { m = new Map([...ref.designs].map(d => [d.toUpperCase(), d])); indexes.set(ref.designs, m); }
  return m;
}

export function matchRow(cat: Cat, p: Parsed | null, ref: Ref): Match {
  if (!p) return review('อ่านขนาดจากชื่อไม่ได้');
  const type = CAT_TYPE[cat];
  const sized = sizeSpecs(type, p, ref);

  if (cat === 'backing') {
    const sameEmboss = sized.filter(s => s.emboss === p.emboss);
    const hit = sameEmboss.filter(s => norm(s.backPrint) === norm(p.backPrint ?? ''));
    if (hit.length === 1) return { code: hit[0].code, status: 'ตรง', reason: '', candidates: [] };
    if (hit.length > 1) return review('BOM มีสเปคพื้นหลังซ้ำกัน', hit.map(s => s.code));
    if (sameEmboss.length) {
      // A ledger name cut short ("MADE IN THAILAN") is only a suggestion: someone confirms it.
      const want = norm(p.backPrint ?? '');
      const prefix = want ? sameEmboss.filter(s => norm(s.backPrint).startsWith(want)) : [];
      const hint = prefix.length === 1 ? ` — แนะนำ ${prefix[0].code} (${prefix[0].backPrint})` : '';
      return review(`มีสเปค ${p.emboss} ขนาดนี้ แต่สกรีนหลัง "${p.backPrint || 'ไม่มี'}" ไม่ตรง${hint}`, sameEmboss.map(s => s.code));
    }
    const spec = newSpec(type, p, [p.emboss && `EM${p.emboss}`, p.backPrint].filter(Boolean).join(' '));
    return { code: null, status: 'เสนอใหม่', reason: `BOM ยังไม่มีพื้นหลัง ${spec.label}`, candidates: [], spec };
  }

  if (cat === 'clear') {
    if (p.colorName && p.colorName !== 'ใส') return review(`BOM ยังไม่แยกสีใสทับหน้า (สี${p.colorName})`, sized.map(s => s.code));
    if (sized.length === 1) return { code: sized[0].code, status: 'ตรง', reason: '', candidates: [] };
    if (sized.length > 1) return review('BOM มีสเปคใสทับหน้าขนาดนี้มากกว่า 1 รายการ', sized.map(s => s.code));
    const spec = newSpec(type, p);
    return { code: null, status: 'เสนอใหม่', reason: `BOM ยังไม่มีใสทับหน้า ${spec.label}`, candidates: [], spec };
  }

  // Colour base and printed share the SP spec (width × thickness).
  if (sized.length > 1) return review('BOM มีสเปคพื้นพิมพ์ขนาดนี้มากกว่า 1 รายการ', sized.map(s => s.code));
  const spec: string | NewPart = sized.length === 1 ? sized[0].code : newSpec(type, p);
  let suffix: string | NewPart;
  if (cat === 'pfcolor') {
    const c = colorPart(p.colorName ?? '', ref);
    if (c.review) return c.review;
    suffix = c.code ?? c.part!;
  } else {
    if (!p.design) return review('อ่านรหัสลายไม่ได้');
    const bare = (x: string) => x.toUpperCase().replace(/^T/, ''); // TL designs are written with or without a leading T
    if (p.codeDesign && bare(p.codeDesign) !== bare(p.design)) {
      return review(`รหัสเดิมกับชื่อระบุลายไม่ตรงกัน (รหัส ${p.codeDesign} · ชื่อ ${p.design})`);
    }
    const byUpper = designIndex(ref);
    const want = p.design.toUpperCase();
    const d = byUpper.get(want) ?? (want.startsWith('T') ? byUpper.get(want.slice(1)) : undefined) ?? null;
    if (!d) return review(`ไม่พบลายใน Design Master: ${p.design}`);
    suffix = d;
  }
  if (typeof spec === 'string' && typeof suffix === 'string') return { code: `${spec}/${suffix}`, status: 'ตรง', reason: '', candidates: [] };
  const missing = [typeof spec !== 'string' && `พื้นพิมพ์ ${spec.label}`, typeof suffix !== 'string' && `สี "${suffix.label}"`].filter(Boolean).join(' และ ');
  return { code: null, status: 'เสนอใหม่', reason: `BOM ยังไม่มี${missing}`, candidates: [], spec, suffix };
}
