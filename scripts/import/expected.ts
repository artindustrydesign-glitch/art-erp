import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readCsvDir } from './csv';

/** Extracts FG_Master computed columns AF–AL (cached workbook values) into the golden fixture. */
const root = join(__dirname, '..', '..');
const rows = readCsvDir(join(root, 'data/import')).FG_Master.slice(1).filter(r => r[0]);
const n = (v: string) => (v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const out: Record<string, { AF: number | null; AG: number | null; AH: number | null; AI: number | null; AJ: number | null; AK: number | null; AL: string }> = {};
for (const r of rows) out[r[0]] = { AF: n(r[31]), AG: n(r[32]), AH: n(r[33]), AI: n(r[34]), AJ: n(r[35]), AK: n(r[36]), AL: r[37] };
writeFileSync(join(root, 'src/lib/bom/__fixtures__/fg_expected.json'), JSON.stringify(out, null, 1) + '\n');
console.log(`wrote ${Object.keys(out).length} FG`);
