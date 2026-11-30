import { afterEach, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

it('throws a Thai setup error when the service key is missing', async () => {
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://x');
  const { createAdminSupabase } = await import('../admin');
  expect(() => createAdminSupabase()).toThrow('ยังไม่ได้ตั้งค่า SUPABASE_SERVICE_ROLE_KEY');
});

it('creates a client when configured', async () => {
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'sb_secret_test');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://localhost:54321');
  const { createAdminSupabase } = await import('../admin');
  expect(typeof createAdminSupabase().schema).toBe('function');
});
