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
const snap = (lines: number) => JSON.stringify({ version: 1, fgCode: 'FG-0050', lines: Array.from({ length: lines }, (_, i) => ({ lineNo: i + 1 })) });
const due = '2099-01-31';

async function toAwaitingApproval(): Promise<string> {
  const id = await asUser(db, U.exp, c => draftOrder(c, customerId));
  await asUser(db, U.exp, c => c.query('select sales.submit_order($1)', [id]));
  await asUser(db, U.plan, c => c.query('select sales.confirm_due($1,$2)', [id, due]));
  return id;
}
const orderRow = (id: string) => asService(db, c => c.query('select * from sales.production_orders where order_id=$1', [id]).then(r => r.rows[0]));

describe('WO numbering', () => {
  it('month taken in Asia/Bangkok', async () => {
    const a = await asService(db, c => c.query(`select core.next_doc_no('TST','2026-11-30T17:30:00Z') n`).then(r => r.rows[0].n));
    const b = await asService(db, c => c.query(`select core.next_doc_no('TST','2026-11-30T16:59:00Z') n`).then(r => r.rows[0].n));
    expect(a).toBe('TST-6912-0001');
    expect(b).toBe('TST-6911-0001');
  });

  it('numbers continue within month', async () => {
    const c2 = await asService(db, c => c.query(`select core.next_doc_no('TST','2026-12-15T03:00:00Z') n`).then(r => r.rows[0].n));
    expect(c2).toBe('TST-6912-0002');
  });

  it('concurrent approvals get distinct numbers', async () => {
    const got = await Promise.all(Array.from({ length: 5 }, () =>
      asService(db, c => c.query(`select core.next_doc_no('CON','2027-01-10T03:00:00Z') n`).then(r => r.rows[0].n as string))));
    expect(new Set(got).size).toBe(5);
    expect(got.sort().at(-1)).toBe('CON-7001-0005');
  });
});

describe('status flow', () => {
  it('happy path draft → released', async () => {
    const id = await toAwaitingApproval();
    const wo = await asUser(db, U.mgr, c => c.query('select sales.approve_order($1,$2::jsonb) wo', [id, snap(1)]).then(r => r.rows[0].wo));
    expect(wo).toMatch(/^WO-\d{4}-0001$/);
    const o = await orderRow(id);
    expect(o).toMatchObject({ status: 'released', wo_no: wo, approved_by: U.mgr });
  });

  it('release emits one event', async () => {
    const id = await toAwaitingApproval();
    const wo = await asUser(db, U.mgr, c => c.query('select sales.approve_order($1,$2::jsonb) wo', [id, snap(1)]).then(r => r.rows[0].wo));
    const ev = await asService(db, c => c.query(`select event_type, payload from core.events where payload->>'order_id'=$1`, [id]).then(r => r.rows));
    expect(ev).toEqual([{ event_type: 'production_order.released', payload: { order_id: id, wo_no: wo, fg_code: 'FG-0050' } }]);
  });

  it('cannot approve without due date / wrong role / mismatched line count', async () => {
    const id = await asUser(db, U.exp, c => draftOrder(c, customerId));
    await asUser(db, U.exp, c => c.query('select sales.submit_order($1)', [id]));
    expect(await errOf(asUser(db, U.mgr, c => c.query('select sales.approve_order($1,$2::jsonb)', [id, snap(1)])))).toContain('ไม่สามารถอนุมัติ');
    await asUser(db, U.plan, c => c.query('select sales.confirm_due($1,$2)', [id, due]));
    expect(await errOf(asUser(db, U.exp, c => c.query('select sales.approve_order($1,$2::jsonb)', [id, snap(1)])))).toContain('ไม่สามารถอนุมัติ');
    expect(await errOf(asUser(db, U.mgr, c => c.query('select sales.approve_order($1,$2::jsonb)', [id, snap(2)])))).toContain('ไม่สามารถอนุมัติ');
    expect((await orderRow(id)).status).toBe('awaiting_approval');
  });

  it('released order cannot be updated by anyone directly', async () => {
    const id = await toAwaitingApproval();
    await asUser(db, U.mgr, c => c.query('select sales.approve_order($1,$2::jsonb)', [id, snap(1)]));
    for (const u of [U.exp, U.mgr, U.plan]) {
      const rc = await asUser(db, u, c => c.query(`update sales.production_orders set notes='x' where order_id=$1`, [id]).then(r => r.rowCount)).catch(() => 0);
      expect(rc).toBe(0);
    }
  });

  it('snapshot unchanged after fg edit', async () => {
    const id = await toAwaitingApproval();
    await asUser(db, U.mgr, c => c.query('select sales.approve_order($1,$2::jsonb)', [id, snap(1)]));
    const before = await asService(db, c => c.query('select snapshot::text s from sales.wo_bom_snapshots where order_id=$1', [id]).then(r => r.rows[0].s));
    await asUser(db, U.bom, c => c.query(`update core.fg_master set weight_std=99 where fg_code='FG-0050'`));
    const after = await asService(db, c => c.query('select snapshot::text s from sales.wo_bom_snapshots where order_id=$1', [id]).then(r => r.rows[0].s));
    expect(after).toBe(before);
  });

  it('submit needs at least one line and the own team', async () => {
    const id = await asUser(db, U.exp, c => c.query(`insert into sales.production_orders(team,customer_id,fg_code) values ('export',$1,'FG-0050') returning order_id`, [customerId]).then(r => r.rows[0].order_id));
    expect(await errOf(asUser(db, U.exp, c => c.query('select sales.submit_order($1)', [id])))).toContain('ต้องมีอย่างน้อย 1 ลาย');
    await asUser(db, U.exp, c => c.query(`insert into sales.production_order_lines(order_id,line_no,design_id,rolls_ordered) values ($1,1,'A020-5',5)`, [id]));
    expect(await errOf(asUser(db, U.dom, c => c.query('select sales.submit_order($1)', [id])))).toContain('ไม่มีสิทธิ์');
  });

  it('confirm_due rejects past dates and non-planners', async () => {
    const id = await asUser(db, U.exp, c => draftOrder(c, customerId));
    await asUser(db, U.exp, c => c.query('select sales.submit_order($1)', [id]));
    expect(await errOf(asUser(db, U.plan, c => c.query(`select sales.confirm_due($1,'2000-01-01')`, [id])))).toContain('วันนัด');
    expect(await errOf(asUser(db, U.exp, c => c.query('select sales.confirm_due($1,$2)', [id, due])))).toContain('ไม่มีสิทธิ์');
  });

  it('return_to_draft requires reason', async () => {
    const id = await toAwaitingApproval();
    expect(await errOf(asUser(db, U.mgr, c => c.query(`select sales.return_to_draft($1,'  ')`, [id])))).toContain('เหตุผล');
    await asUser(db, U.mgr, c => c.query(`select sales.return_to_draft($1,'แก้จำนวน')`, [id]));
    expect(await orderRow(id)).toMatchObject({ status: 'draft', returned_reason: 'แก้จำนวน' });
  });

  it('cancel by owner in draft, by manager before release', async () => {
    const a = await asUser(db, U.exp, c => draftOrder(c, customerId));
    await asUser(db, U.exp, c => c.query(`select sales.cancel_order($1,'ลูกค้ายกเลิก')`, [a]));
    expect((await orderRow(a)).status).toBe('cancelled');
    const b = await toAwaitingApproval();
    expect(await errOf(asUser(db, U.exp, c => c.query(`select sales.cancel_order($1,'x')`, [b])))).toContain('ไม่มีสิทธิ์');
    await asUser(db, U.mgr, c => c.query(`select sales.cancel_order($1,'x')`, [b]));
    expect((await orderRow(b)).status).toBe('cancelled');
  });
});

describe('display names', () => {
  it('active users can read display names only', async () => {
    const rows = await asUser(db, U.exp, c => c.query('select * from core.display_names($1::uuid[])', [[U.mgr, U.plan]]).then(r => r.rows));
    expect(rows.map(r => r.display_name).sort()).toEqual(['Mgr', 'Plan']);
    expect(Object.keys(rows[0]).sort()).toEqual(['display_name', 'id']);
  });
});
