import { afterAll, beforeAll, expect, it } from 'vitest';
import { asUser, createTestDb, type TestDb } from './harness';

let db: TestDb;
beforeAll(async () => { db = await createTestDb(); });
afterAll(async () => { await db?.drop(); });

it('harness smoke: auth.uid() reflects asUser', async () => {
  const uid = '00000000-0000-0000-0000-000000000001';
  const got = await asUser(db, uid, c => c.query('select auth.uid() as u').then(r => r.rows[0].u));
  expect(got).toBe(uid);
});
