import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { asService, asUser, createTestDb, type TestDb } from './harness';
import { ADMIN_UID } from './fixtures';
import { draftOrder, seedSales, U } from './salesFixtures';

// Company rule: admin sees everything but cannot act in another department's functions.
let db: TestDb;
let order: string;
let customer: string;
const err = (p: Promise<unknown>) => p.then(() => 'ok', e => (e as Error).message);
const asAdmin = <T>(f: Parameters<typeof asUser<T>>[2]) => asUser(db, ADMIN_UID, f);

beforeAll(async () => {
  db = await createTestDb();
  await asService(db, async c => {
    customer = await seedSales(c);
    await c.query(`insert into core.formula_header(formula_code, formula_type, formula_name, density) values ('BK-T','BK','t',1.7) on conflict do nothing`);
    await c.query(`insert into core.events(event_type, payload) values ('x', '{}')`);
  });
  order = await asUser(db, U.exp, c => draftOrder(c, customer));
});
afterAll(async () => { await db?.drop(); });

describe('admin sees everything', () => {
  it('draft orders of every team and their lines', async () => {
    expect(await asAdmin(c => c.query('select count(*)::int n from sales.production_orders where order_id=$1', [order]).then(r => r.rows[0].n))).toBe(1);
    expect(await asAdmin(c => c.query('select count(*)::int n from sales.production_order_lines where order_id=$1', [order]).then(r => r.rows[0].n))).toBe(1);
  });
  it('formulas and events', async () => {
    expect(await asAdmin(c => c.query('select count(*)::int n from core.formula_header').then(r => r.rows[0].n))).toBeGreaterThan(0);
    expect(await asAdmin(c => c.query('select count(*)::int n from core.events').then(r => r.rows[0].n))).toBeGreaterThan(0);
  });
  it('all profiles (user management stays with admin)', async () => {
    expect(await asAdmin(c => c.query('select count(*)::int n from core.profiles').then(r => r.rows[0].n))).toBeGreaterThan(1);
  });
});

describe('admin cannot act for other departments', () => {
  it('cannot submit, confirm due, return, cancel or approve', async () => {
    expect(await err(asAdmin(c => c.query('select sales.submit_order($1)', [order])))).toMatch(/ไม่มีสิทธิ์/);
    await asService(db, c => c.query(`update sales.production_orders set status='awaiting_due' where order_id=$1`, [order]));
    expect(await err(asAdmin(c => c.query(`select sales.confirm_due($1, current_date + 7)`, [order])))).toMatch(/ไม่มีสิทธิ์/);
    expect(await err(asAdmin(c => c.query(`select sales.return_to_draft($1, 'x')`, [order])))).toMatch(/ไม่มีสิทธิ์/);
    expect(await err(asAdmin(c => c.query(`select sales.cancel_order($1, 'x')`, [order])))).toMatch(/ไม่มีสิทธิ์/);
    // users without a sales team (team = null) must not slip through the team comparison either
    expect(await err(asUser(db, U.plan, c => c.query(`select sales.cancel_order($1, 'x')`, [order])))).toMatch(/ไม่มีสิทธิ์/);
    await asService(db, c => c.query(`update sales.production_orders set status='awaiting_approval', prelim_due_date=current_date + 7 where order_id=$1`, [order]));
    expect(await err(asAdmin(c => c.query(`select sales.approve_order($1, '{"fgCode":"FG-0050","lines":[{}]}'::jsonb)`, [order])))).toMatch(/ไม่มีสิทธิ์/);
  });
  it('cannot open orders, add customers, edit FG or create FG', async () => {
    expect(await err(asAdmin(c => c.query(`insert into sales.production_orders(team,customer_id,fg_code) values ('export',$1,'FG-0050')`, [customer])))).toMatch(/row-level security/);
    expect(await err(asAdmin(c => c.query(`insert into core.customers(name) values ('ADMIN-CO')`)))).toMatch(/row-level security/);
    expect(await asAdmin(c => c.query(`update core.fg_master set weight_std=2 where fg_code='FG-0050'`).then(r => r.rowCount))).toBe(0);
    expect(await err(asAdmin(c => c.query('select core.next_fg_code()')))).toMatch(/ไม่มีสิทธิ์/);
  });
});
