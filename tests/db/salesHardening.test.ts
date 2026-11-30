import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { asService, asUser, createTestDb, type TestDb } from './harness';
import { draftOrder, seedSales, U } from './salesFixtures';

let db: TestDb;
let customerId: string;
beforeAll(async () => {
  db = await createTestDb();
  customerId = await asService(db, seedSales);
  await asService(db, c => c.query(`insert into core.designs(design_id,design_status,print_color_raw) values ('C300-1','ยกเลิก','ขาว')`));
});
afterAll(async () => { await db?.drop(); });
const errOf = (p: Promise<unknown>) => p.then(() => '').catch(e => (e as Error).message);

describe('final review fixes', () => {
  it('sales cannot set system columns on own draft', async () => {
    const id = await asUser(db, U.exp, c => draftOrder(c, customerId));
    for (const sql of [
      `update sales.production_orders set wo_no='WO-6911-0001' where order_id=$1`,
      `update sales.production_orders set prelim_due_date='2099-01-01' where order_id=$1`,
      `update sales.production_orders set created_by='${U.mgr}' where order_id=$1`,
      `update sales.production_orders set approved_by='${U.mgr}' where order_id=$1`,
      `update sales.production_order_lines set rolls_produced=5 where order_id=$1`,
    ]) expect(await errOf(asUser(db, U.exp, c => c.query(sql, [id])))).toMatch(/permission denied/);
    expect(await errOf(asUser(db, U.exp, c => c.query(`insert into sales.production_orders(team,customer_id,fg_code,wo_no) values ('export',$1,'FG-0050','WO-X')`, [customerId])))).toMatch(/permission denied/);
    // editable columns still work
    const rc = await asUser(db, U.exp, c => c.query(`update sales.production_orders set notes='ok', pi_no='PI.1' where order_id=$1`, [id]).then(r => r.rowCount));
    expect(rc).toBe(1);
  });

  it('sales cannot resolve their own fg_request', async () => {
    expect(await errOf(asUser(db, U.exp, c => c.query(
      `insert into core.fg_requests(width_input,thickness_mm,length,length_uom,status,fg_code) values ('72',0.4,25,'M','done','FG-0050')`)))).toMatch(/permission denied/);
  });

  it('submit_order rejects a cancelled design', async () => {
    const id = await asUser(db, U.exp, c => draftOrder(c, customerId));
    await asUser(db, U.exp, c => c.query(`insert into sales.production_order_lines(order_id,line_no,design_id,rolls_ordered) values ($1,2,'C300-1',5)`, [id]));
    expect(await errOf(asUser(db, U.exp, c => c.query('select sales.submit_order($1)', [id])))).toContain('ลายถูกยกเลิก');
  });

  it('approval freezes the FG spec on the order', async () => {
    const id = await asUser(db, U.exp, c => draftOrder(c, customerId));
    await asUser(db, U.exp, c => c.query('select sales.submit_order($1)', [id]));
    await asUser(db, U.plan, c => c.query(`select sales.confirm_due($1,'2099-01-31')`, [id]));
    const snap = { version: 1, fgCode: 'FG-0050', fgSpec: { specText: '72x0.35x20M | CM001/008 | 73*2.7*4' }, lines: [{ lineNo: 1 }] };
    await asUser(db, U.mgr, c => c.query('select sales.approve_order($1,$2::jsonb)', [id, JSON.stringify(snap)]));
    await asUser(db, U.bom, c => c.query(`update core.fg_master set core_spec='99*9*9' where fg_code='FG-0050'`));
    const spec = await asUser(db, U.exp, c => c.query('select fg_spec from sales.production_orders where order_id=$1', [id]).then(r => r.rows[0].fg_spec));
    expect(spec).toEqual({ specText: '72x0.35x20M | CM001/008 | 73*2.7*4' });
  });
});
