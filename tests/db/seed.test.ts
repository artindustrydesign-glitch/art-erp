import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { readCsvDir } from '../../scripts/import/csv';
import { buildMasterData } from '../../scripts/import/build';
import { toSeedSql } from '../../scripts/import/seedSql';
import { asService, createTestDb, type TestDb } from './harness';

let db: TestDb;
const { data } = buildMasterData(readCsvDir(join(__dirname, '../../data/import')));
beforeAll(async () => { db = await createTestDb(); });
afterAll(async () => { await db?.drop(); });

it('seed loads into fresh schema', async () => {
  const sql = toSeedSql(data);
  await asService(db, c => c.query(sql));
  const n = await asService(db, c => c.query('select count(*)::int n from core.fg_master').then(r => r.rows[0].n));
  expect(n).toBe(data.fg.length);
  const w = await asService(db, c => c.query(`select width_input from core.fg_master where fg_code='FG-0050'`).then(r => r.rows[0].width_input));
  expect(w).toBe('72');
});

it('seed is idempotent', async () => {
  await asService(db, c => c.query(toSeedSql(data)));
  const n = await asService(db, c => c.query('select count(*)::int n from core.formula_line').then(r => r.rows[0].n));
  expect(n).toBe([...data.formulas.values()].reduce((a, f) => a + f.lines.length, 0));
});

it('re-running seed keeps edits made in the app (final review fix)', async () => {
  await asService(db, c => c.query(`update core.fg_master set pf_thickness_mm=0.06 where fg_code='FG-0050'`));
  await asService(db, c => c.query(toSeedSql(data)));
  const v = await asService(db, c => c.query(`select pf_thickness_mm from core.fg_master where fg_code='FG-0050'`).then(r => r.rows[0].pf_thickness_mm));
  expect(Number(v)).toBe(0.06);
});
