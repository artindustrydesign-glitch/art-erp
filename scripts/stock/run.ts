/** Build Art stock data in BOM codes from the old ledgers. Usage: npm run stock:build [-- YYYY-MM-DD cut-over date] */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readCsvDir } from '../import/csv';
import { assignProposals, buildOutputs, CAT_LABEL, type Row } from './build';
import { matchRow, parseOld, type Cat, type Ref, type Spec } from './match';

const root = join(__dirname, '..', '..', 'data', 'stock');
const bom = readCsvDir(join(root, 'bom'));
const src = readCsvDir(join(root, 'source'));
const designs = readCsvDir(join(__dirname, '..', '..', 'data', 'import'))['Design_ลิงก์'];

const ref: Ref = {
  specs: bom.sf_specs.slice(1).filter(r => /^S[BPC]-\d+$/.test(r[0])).map((r): Spec => ({
    code: r[0], type: r[1] as Spec['type'], name: r[2], width: Number(r[3]), thickness: Number(r[4]), backPrint: (r[6] ?? '').trim(),
    emboss: /EM(\d{3})/.exec(r[2])?.[1] ?? '',
  })),
  colors: bom.colors.slice(1).filter(r => r[0]).map(r => ({ code: r[0], name: r[1] })),
  designs: new Set(designs.slice(1).map(r => (r[0] ?? '').trim()).filter(Boolean)),
};

const cats = Object.keys(CAT_LABEL) as Cat[];
const ledgerDate = Object.fromEntries(cats.map(c => [c, readFileSync(join(root, 'source', `${c}.csv.date`), 'utf8').trim()])) as Record<Cat, string>;
const cutover = process.argv[2] ?? Object.values(ledgerDate).sort().at(-1)!;

const rows: Row[] = assignProposals(cats.flatMap(cat => src[cat].slice(1).filter(r => r[0]).map(r => {
  const parsed = parseOld(cat, r[0], r[1]);
  return { cat, oldCode: r[0], name: r[1], balance: Number(r[2]) || 0, lastMove: r[3], parsed, match: matchRow(cat, parsed, ref) };
})), ref);

const out = buildOutputs(rows, ref, cutover, ledgerDate);
const dir = join(root, 'out');
mkdirSync(dir, { recursive: true });
const csv = (head: string[], body: (string | number)[][]) =>
  [head, ...body].map(r => r.map(v => { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\n') + '\n';
const ITEM = ['code', 'category', 'name', 'width', 'thickness', 'unit', 'active', 'note'] as const;
const TXN = ['id', 'date', 'code', 'type', 'qty', 'note', 'user', 'createdAt', 'reason', 'docNo'] as const;
for (const c of cats) writeFileSync(join(dir, `items_${c}.csv`), csv([...ITEM], out.items[c].map(i => ITEM.map(k => i[k]))));
writeFileSync(join(dir, 'opening.csv'), csv([...TXN], out.opening.map(t => TXN.map(k => t[k]))));
writeFileSync(join(dir, 'code_map.csv'), csv(['หมวด', 'รหัสเดิม', 'ชื่อเดิม', 'รหัสใหม่', 'สถานะ', 'เหตุผล', 'ตัวเลือก', 'ยอดคงเหลือ (หลา)'],
  out.map.map(m => [m.category, m.oldCode, m.oldName, m.newCode, m.status, m.reason, m.candidates, m.balance])));

const lines = [`วันเริ่มใช้ (ยอดยกมา): ${cutover}`, ''];
let ok = true;
for (const c of cats) {
  const m = out.map.filter(x => x.category === CAT_LABEL[c]);
  const n = (s: string) => m.filter(x => x.status === s).length;
  const t = out.totals[c];
  const balanced = Math.abs(t.before - t.after - t.review) < 0.001;
  ok &&= balanced;
  lines.push(`${CAT_LABEL[c]} (ไฟล์เดิมถึง ${ledgerDate[c]}): รหัสเดิม ${m.length} · ตรง ${n('ตรง')} · เสนอใหม่ ${n('เสนอใหม่')} · ต้องตรวจ ${n('ต้องตรวจ')} → รายการใหม่ ${out.items[c].length} (ใช้งาน ${out.items[c].filter(i => i.active === 'TRUE').length})`);
  lines.push(`   ยอดรวม ${t.before.toLocaleString('en-US')} หลา = ยกมา ${t.after.toLocaleString('en-US')} + รอตรวจ ${t.review.toLocaleString('en-US')} ${balanced ? '✓' : '✗ ไม่เท่ากัน'}`);
}
writeFileSync(join(dir, 'report.txt'), lines.join('\n') + '\n');
console.log(lines.join('\n'));
if (!ok) process.exit(1);
