import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Server-only privileged client. Used ONLY to read production formulas for server-side order validation,
 * because formulas are hidden from sales roles by RLS. Never import this from a client component.
 */
export function createAdminSupabase(): SupabaseClient {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim(); // a pasted key often carries a stray space or newline
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!key || !url) throw new Error('ยังไม่ได้ตั้งค่า SUPABASE_SERVICE_ROLE_KEY บนเซิร์ฟเวอร์ (ดูคู่มือขั้นที่ 5)');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
