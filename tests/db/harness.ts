import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import pg from 'pg';

const ROOT = join(__dirname, '..', '..');
const ADMIN_URL = process.env.TEST_PG_URL ?? 'postgres://postgres:postgres@localhost:5432/postgres';

export interface TestDb {
  pool: pg.Pool;
  name: string;
  drop(): Promise<void>;
}

function urlForDb(name: string): string {
  const u = new URL(ADMIN_URL);
  u.pathname = `/${name}`;
  return u.toString();
}

/** Fresh database with the Supabase auth stub and every migration applied in name order. */
export async function createTestDb(): Promise<TestDb> {
  const name = `art_test_${randomBytes(4).toString('hex')}`;
  const admin = new pg.Client({ connectionString: ADMIN_URL });
  await admin.connect();
  await admin.query(`create database ${name}`);
  await admin.end();

  const pool = new pg.Pool({ connectionString: urlForDb(name), max: 4 });
  const files = [
    join(ROOT, 'supabase/test-support/auth_stub.sql'),
    ...readdirSync(join(ROOT, 'supabase/migrations'))
      .filter(f => f.endsWith('.sql'))
      .sort()
      .map(f => join(ROOT, 'supabase/migrations', f)),
  ];
  for (const f of files) {
    try {
      await pool.query(readFileSync(f, 'utf8'));
    } catch (e) {
      throw new Error(`applying ${f}: ${(e as Error).message}`);
    }
  }

  return {
    pool,
    name,
    async drop() {
      await pool.end();
      const c = new pg.Client({ connectionString: ADMIN_URL });
      await c.connect();
      await c.query(`drop database if exists ${name} with (force)`);
      await c.end();
    },
  };
}

/** Runs fn in a transaction as an authenticated user (uid) or as anon (null). Commits on success, rolls back on error. */
export async function asUser<T>(db: TestDb, uid: string | null, fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await db.pool.connect();
  try {
    await c.query('begin');
    if (uid === null) {
      await c.query('set local role anon');
    } else {
      await c.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid]);
      await c.query('set local role authenticated');
    }
    const result = await fn(c);
    await c.query('commit');
    return result;
  } catch (e) {
    await c.query('rollback').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

/** Runs fn as the superuser (bypasses RLS); commits. For test setup and assertions. */
export async function asService<T>(db: TestDb, fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await db.pool.connect();
  try {
    return await fn(c);
  } finally {
    c.release();
  }
}
