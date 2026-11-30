import { afterAll, beforeAll, expect, it } from 'vitest';
import { asService, asUser, createTestDb, type TestDb } from './harness';
import { SALES_UID, seedBasic } from './fixtures';

let db: TestDb;
beforeAll(async () => {
  db = await createTestDb();
  await asService(db, seedBasic);
  await asService(db, c => c.query(`insert into core.designs(design_id, design_status, image_file_id) values ('IMG-1','พร้อมใช้งาน','fid1') on conflict (design_id) do update set image_file_id = 'fid1'`));
});
afterAll(async () => { await db?.drop(); });

it('active users can read design image ids', async () => {
  const fid = await asUser(db, SALES_UID, c => c.query(`select image_file_id from core.designs where design_id='IMG-1'`).then(r => r.rows[0]?.image_file_id));
  expect(fid).toBe('fid1');
});

it('image seed update leaves other design columns alone', async () => {
  await asService(db, async c => {
    await c.query(`update core.designs set design_status='มีตำหนิ' where design_id='IMG-1'`);
    await c.query(`update core.designs d set image_file_id = v.image_file_id from (values ('IMG-1','fid2')) v(design_id, image_file_id)
                   where d.design_id = v.design_id and d.image_file_id is distinct from v.image_file_id`);
  });
  const row = await asService(db, c => c.query(`select design_status, image_file_id from core.designs where design_id='IMG-1'`).then(r => r.rows[0]));
  expect(row).toEqual({ design_status: 'มีตำหนิ', image_file_id: 'fid2' });
});
