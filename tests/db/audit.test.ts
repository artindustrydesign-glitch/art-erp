import { afterAll, beforeAll, expect, it } from 'vitest';
import { asService, asUser, createTestDb, type TestDb } from './harness';
import { BOM_UID, seedBasic } from './fixtures';

let db: TestDb;
beforeAll(async () => {
  db = await createTestDb();
  await asService(db, seedBasic);
  await asService(db, c => c.query('truncate core.audit_log'));
});
afterAll(async () => { await db?.drop(); });

it('update by bom_admin writes audit row with actor and old/new', async () => {
  await asUser(db, BOM_UID, c => c.query(`update core.fg_master set weight_std=18.20 where fg_code='FG-0050'`));
  const r = await asService(db, c => c.query(`select * from core.audit_log where table_name='fg_master'`));
  expect(r.rows).toHaveLength(1);
  expect(r.rows[0]).toMatchObject({ action: 'UPDATE', row_pk: 'FG-0050', actor: BOM_UID });
  expect(Number(r.rows[0].old_row.weight_std)).toBe(18.14);
  expect(Number(r.rows[0].new_row.weight_std)).toBe(18.2);
});

it('composite-key table audit row joins pk parts', async () => {
  await asService(db, c => c.query(`insert into core.rm_master(rm_code,rm_name,uom) values ('RM-C001','PVC Resin','กก.')`));
  await asUser(db, BOM_UID, c => c.query(`insert into core.formula_line(formula_code,rm_code,qty) values ('CL-01','RM-C001',100)`));
  const r = await asService(db, c => c.query(`select row_pk, actor from core.audit_log where table_name='formula_line'`));
  expect(r.rows).toEqual([{ row_pk: 'CL-01|RM-C001', actor: BOM_UID }]);
});

it('users cannot write audit_log directly', async () => {
  const err = await asUser(db, BOM_UID, c => c.query(`insert into core.audit_log(table_name,row_pk,action) values ('x','y','INSERT')`)).catch(e => (e as Error).message);
  expect(String(err)).toMatch(/permission denied|row-level security/);
});
