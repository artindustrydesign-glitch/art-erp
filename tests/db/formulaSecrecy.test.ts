import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { asService, asUser, createTestDb, type TestDb } from './harness';
import { draftOrder, seedSales, U } from './salesFixtures';

const EXEC = '00000000-0000-0000-0000-00000000f001';
const PROD = '00000000-0000-0000-0000-00000000f002';
let db: TestDb;
beforeAll(async () => {
  db = await createTestDb();
  const customerId = await asService(db, seedSales);
  await asService(db, async c => {
    await c.query(`insert into auth.users(id,email) values ($1,'exec@x'),($2,'prod@x')`, [EXEC, PROD]);
    await c.query(`insert into core.profiles(id,display_name,roles) values ($1,'Exec','{executive}'),($2,'Prod','{production}')`, [EXEC, PROD]);
    await c.query(`insert into core.rm_master(rm_code,rm_name,uom) values ('RM-C001','PVC','กก.')`);
    await c.query(`insert into core.formula_line(formula_code,rm_code,qty) values ('CL-01','RM-C001',100)`);
  });
  const id = await asUser(db, U.exp, c => draftOrder(c, customerId));
  await asUser(db, U.exp, c => c.query('select sales.submit_order($1)', [id]));
  await asUser(db, U.plan, c => c.query(`select sales.confirm_due($1,'2099-01-31')`, [id]));
  await asUser(db, U.mgr, c => c.query('select sales.approve_order($1,$2::jsonb)', [id, JSON.stringify({ fgCode: 'FG-0050', lines: [{ lineNo: 1 }] })]));
});
afterAll(async () => { await db?.drop(); });

const count = (uid: string, table: string) =>
  asUser(db, uid, c => c.query(`select count(*)::int n from ${table}`).then(r => r.rows[0].n as number));

describe('formulas visible only to production and planning', () => {
  it('executive cannot read formula rows through the audit log; admin can', async () => {
    const q = `select count(*)::int n from core.audit_log where table_name in ('formula_header','formula_line')`;
    expect(await asUser(db, EXEC, c => c.query(q).then(r => r.rows[0].n))).toBe(0);
    expect(await asUser(db, EXEC, c => c.query(`select count(*)::int n from core.audit_log`).then(r => r.rows[0].n))).toBeGreaterThan(0);
    expect(await asUser(db, '00000000-0000-0000-0000-0000000000c1', c => c.query(q).then(r => r.rows[0].n))).toBeGreaterThan(0);
  });

  for (const table of ['core.formula_header', 'core.formula_line', 'sales.wo_bom_snapshots']) {
    it(`sales, manager and executive cannot read ${table}`, async () => {
      for (const u of [U.exp, U.dom, U.mgr, EXEC]) expect(await count(u, table)).toBe(0);
    });
    it(`planner, production and bom_admin can read ${table}`, async () => {
      for (const u of [U.plan, PROD, U.bom]) expect(await count(u, table)).toBeGreaterThan(0);
    });
  }
});
