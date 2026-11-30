'use server';

import { redirect } from 'next/navigation';
import { createServerSupabase } from '../supabase/server';

export async function signOut() {
  const db = await createServerSupabase();
  await db.auth.signOut();
  redirect('/login');
}
