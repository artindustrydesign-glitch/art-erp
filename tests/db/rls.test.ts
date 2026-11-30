import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { asService, asUser, createTestDb, type TestDb } from './harness';
import { ADMIN_UID, BOM_UID, SALES_UID, seedBasic } from './fixtures';

let db: TestDb;
beforeAll(async () => {
  db = await createTestDb();
  await asService(db, seedBasic);
});
afterAll(async () => { await db?.drop(); });

const readWeight = () =>
  asService(db, c => c.query(`select weight_std from core.fg_master where fg_code='FG-0050'`).then(r => r.rows[0].weight_std));

describe('master data RLS', () => {
  it('sales user can read fg_master', async () => {
    const n = await asUser(db, SALES_UID, c => c.query('select count(*)::int n from core.fg_master').then(r => r.rows[0].n));
    expect(n).toBe(1);
  });

  it('sales user cannot update fg_master', async () => {
    const before = await readWeight();
    const rc = await asUser(db, SALES_UID, c => c.query(`update core.fg_master set weight_std=1 where fg_code='FG-0050'`).then(r => r.rowCount));
    expect(rc).toBe(0);
    expect(await readWeight()).toBe(before);
  });

  it('bom_admin can update fg_master', async () => {
    const rc = await asUser(db, BOM_UID, c => c.query(`update core.fg_master set weight_std=18.20 where fg_code='FG-0050'`).then(r => r.rowCount));
    expect(rc).toBe(1);
    expect(Number(await readWeight())).toBe(18.2);
  });

  it('anon sees nothing', async () => {
    const result = await asUser(db, null, c => c.query('select count(*)::int n from core.fg_master').then(r => r.rows[0].n)).catch(e => (e as Error).message);
    expect(result === 0 || /permission denied/.test(String(result))).toBe(true);
  });

  it('inactive admin has no rights', async () => {
    await asService(db, c => c.query('update core.profiles set active=false where id=$1', [ADMIN_UID]));
    const rc = await asUser(db, ADMIN_UID, c => c.query(`update core.fg_master set weight_std=2 where fg_code='FG-0050'`).then(r => r.rowCount));
    expect(rc).toBe(0);
  });

  it('user sees only own profile; admin sees all', async () => {
    await asService(db, c => c.query('update core.profiles set active=true where id=$1', [ADMIN_UID]));
    const own = await asUser(db, SALES_UID, c => c.query('select id from core.profiles').then(r => r.rows.map(x => x.id)));
    expect(own).toEqual([SALES_UID]);
    const all = await asUser(db, ADMIN_UID, c => c.query('select count(*)::int n from core.profiles').then(r => r.rows[0].n));
    expect(all).toBe(3);
  });
});

describe('read access requires an active profile (final review fix)', () => {
  const NOPROFILE_UID = '00000000-0000-0000-0000-0000000000d1';

  it('inactive user cannot read master data', async () => {
    await asService(db, c => c.query('update core.profiles set active=false where id=$1', [SALES_UID]));
    const n = await asUser(db, SALES_UID, c => c.query('select count(*)::int n from core.fg_master').then(r => r.rows[0].n));
    expect(n).toBe(0);
    await asService(db, c => c.query('update core.profiles set active=true where id=$1', [SALES_UID]));
  });

  it('signed-in user without a profile cannot read master data', async () => {
    await asService(db, c => c.query(`insert into auth.users(id,email) values ($1,'new@x')`, [NOPROFILE_UID]));
    const n = await asUser(db, NOPROFILE_UID, c => c.query('select count(*)::int n from core.formula_header').then(r => r.rows[0].n));
    expect(n).toBe(0);
  });
});
