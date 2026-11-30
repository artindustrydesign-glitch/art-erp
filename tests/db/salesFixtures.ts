import type pg from 'pg';
import { seedBasic } from './fixtures';

export const U = {
  exp: '00000000-0000-0000-0000-00000000e001',
  dom: '00000000-0000-0000-0000-00000000d001',
  mgr: '00000000-0000-0000-0000-00000000a001',
  plan: '00000000-0000-0000-0000-00000000b001',
  bom: '00000000-0000-0000-0000-0000000000b1', // from seedBasic
};

/** seedBasic + sales users, one customer, two designs. Returns the customer id. */
export async function seedSales(c: pg.PoolClient): Promise<string> {
  await seedBasic(c);
  const users: [string, string, string][] = [[U.exp, 'Exp', 'sales_export'], [U.dom, 'Dom', 'sales_domestic'], [U.mgr, 'Mgr', 'sales_manager'], [U.plan, 'Plan', 'planner']];
  for (const [id, name, role] of users) {
    await c.query(`insert into auth.users(id,email) values ($1,$2)`, [id, `${name}@x`]);
    await c.query(`insert into core.profiles(id,display_name,roles) values ($1,$2,$3)`, [id, name, `{${role}}`]);
  }
  await c.query(`insert into core.designs(design_id,design_status,print_color_raw) values ('A020-5','พร้อมใช้งาน','ขาว'),('A224-5','พร้อมใช้งาน','ขาว')`);
  return c.query(`insert into core.customers(name) values ('NANCHEONG') returning customer_id`).then(r => r.rows[0].customer_id);
}

/** Draft order owned by the export team, with one line. */
export async function draftOrder(c: pg.PoolClient, customerId: string): Promise<string> {
  const id = await c.query(`insert into sales.production_orders(team,customer_id,fg_code,pi_no) values ('export',$1,'FG-0050','PI.2047') returning order_id`, [customerId])
    .then(r => r.rows[0].order_id);
  await c.query(`insert into sales.production_order_lines(order_id,line_no,design_id,rolls_ordered) values ($1,1,'A020-5',108)`, [id]);
  return id;
}
