import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { asService, asUser, createTestDb, type TestDb } from './harness';
import { draftOrder, seedSales, U } from './salesFixtures';

let db: TestDb;
let customerId: string;
beforeAll(async () => {
  db = await createTestDb();
  customerId = await asService(db, seedSales);
});
afterAll(async () => { await db?.drop(); });

const errOf = (p: Promise<unknown>) => p.then(() => '').catch(e => (e as Error).message);

describe('sales RLS', () => {
  it('export sales creates draft for own team only', async () => {
    const id = await asUser(db, U.exp, c => draftOrder(c, customerId));
    expect(id).toBeTruthy();
    const err = await errOf(asUser(db, U.exp, c => c.query(`insert into sales.production_orders(team,customer_id,fg_code) values ('domestic',$1,'FG-0050')`, [customerId])));
    expect(err).toMatch(/row-level security/);
    const err2 = await errOf(asUser(db, U.exp, c => c.query(`insert into sales.production_orders(team,customer_id,fg_code,status) values ('export',$1,'FG-0050','released')`, [customerId])));
    expect(err2).toMatch(/row-level security|permission denied/);
  });

  it('other team cannot edit draft but can read it', async () => {
    const id = await asUser(db, U.exp, c => draftOrder(c, customerId));
    const rc = await asUser(db, U.dom, c => c.query(`update sales.production_orders set notes='x' where order_id=$1`, [id]).then(r => r.rowCount));
    expect(rc).toBe(0);
    const lineRc = await asUser(db, U.dom, c => c.query(`update sales.production_order_lines set rolls_ordered=1 where order_id=$1`, [id]).then(r => r.rowCount));
    expect(lineRc).toBe(0);
    const seen = await asUser(db, U.dom, c => c.query(`select 1 from sales.production_orders where order_id=$1`, [id]).then(r => r.rowCount));
    expect(seen).toBe(1);
  });

  it('planner cannot see drafts', async () => {
    const n = await asUser(db, U.plan, c => c.query(`select count(*)::int n from sales.production_orders where status='draft'`).then(r => r.rows[0].n));
    expect(n).toBe(0);
  });

  it('sales cannot read wo_bom_snapshots', async () => {
    const err = await errOf(asUser(db, U.exp, c => c.query(`select * from sales.wo_bom_snapshots`)));
    const n = err ? -1 : await asUser(db, U.exp, c => c.query(`select count(*)::int n from sales.wo_bom_snapshots`).then(r => r.rows[0].n));
    expect(err === '' ? n === 0 : /permission denied/.test(err)).toBe(true);
  });

  it('duplicate design on one order rejected', async () => {
    const id = await asUser(db, U.exp, c => draftOrder(c, customerId));
    const err = await errOf(asUser(db, U.exp, c => c.query(`insert into sales.production_order_lines(order_id,line_no,design_id,rolls_ordered) values ($1,2,'A020-5',10)`, [id])));
    expect(err).toMatch(/duplicate key/);
  });

  it('rolls must be positive', async () => {
    const id = await asUser(db, U.exp, c => draftOrder(c, customerId));
    const err = await errOf(asUser(db, U.exp, c => c.query(`insert into sales.production_order_lines(order_id,line_no,design_id,rolls_ordered) values ($1,2,'A224-5',0)`, [id])));
    expect(err).toMatch(/check constraint/);
  });

  it('sales cannot read doc_sequences or write events', async () => {
    expect(await errOf(asUser(db, U.exp, c => c.query(`select * from core.doc_sequences`)))).toMatch(/permission denied/);
    expect(await errOf(asUser(db, U.mgr, c => c.query(`insert into core.events(event_type,payload) values ('x','{}')`)))).toMatch(/permission denied|row-level/);
  });
});
