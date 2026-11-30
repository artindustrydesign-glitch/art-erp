import { afterAll, beforeAll, expect, it } from 'vitest';
import { asService, asUser, createTestDb, type TestDb } from './harness';
import { BOM_UID, SALES_UID, seedBasic } from './fixtures';

const PLAN_UID = '00000000-0000-0000-0000-0000000000e1';
let db: TestDb;
beforeAll(async () => {
  db = await createTestDb();
  await asService(db, seedBasic);
  await asService(db, async c => {
    await c.query(`insert into auth.users(id,email) values ($1,'plan@x')`, [PLAN_UID]);
    await c.query(`insert into core.profiles(id,display_name,roles) values ($1,'Plan','{planner}')`, [PLAN_UID]);
  });
});
afterAll(async () => { await db?.drop(); });

it('sales can add customer, planner cannot', async () => {
  const ok = await asUser(db, SALES_UID, c => c.query(`insert into core.customers(name) values ('NANCHEONG') returning name`).then(r => r.rowCount));
  expect(ok).toBe(1);
  const err = await asUser(db, PLAN_UID, c => c.query(`insert into core.customers(name) values ('X')`)).catch(e => (e as Error).message);
  expect(String(err)).toMatch(/row-level security/);
});

it('next_fg_code returns next number after existing codes', async () => {
  const code = await asUser(db, BOM_UID, c => c.query('select core.next_fg_code() as c').then(r => r.rows[0].c));
  expect(code).toBe('FG-0051'); // seedBasic has FG-0050
});

it('bom_admin resolves fg_request; sales cannot', async () => {
  const id = await asUser(db, SALES_UID, c => c.query(
    `insert into core.fg_requests(width_input,thickness_mm,length,length_uom,emboss_front,emboss_back,core_spec)
     values ('72',0.4,25,'M','CM001','008','73*2.0*3') returning request_id`).then(r => r.rows[0].request_id));
  const salesRc = await asUser(db, SALES_UID, c => c.query(`update core.fg_requests set status='done' where request_id=$1`, [id]).then(r => r.rowCount));
  expect(salesRc).toBe(0);
  const bomRc = await asUser(db, BOM_UID, c => c.query(`update core.fg_requests set status='done', fg_code='FG-0050' where request_id=$1`, [id]).then(r => r.rowCount));
  expect(bomRc).toBe(1);
});
