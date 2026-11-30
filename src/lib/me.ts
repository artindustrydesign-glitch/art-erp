import type { SupabaseClient } from '@supabase/supabase-js';

export type Role = 'sales_export' | 'sales_domestic' | 'sales_manager' | 'planner' | 'production' | 'bom_admin' | 'executive' | 'admin';
export interface Me { id: string; displayName: string; roles: Set<Role>; team: 'export' | 'domestic' | null; active: boolean }

/** Current user's profile. Admin implies every role except a sales team. */
export async function getMe(supabase: SupabaseClient): Promise<Me | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.schema('core').from('profiles').select('display_name, roles, active').eq('id', user.id).maybeSingle();
  const roles = new Set<Role>((data?.roles ?? []) as Role[]);
  if (roles.has('admin')) (['sales_manager', 'planner', 'production', 'bom_admin', 'executive'] as Role[]).forEach(r => roles.add(r));
  const team = roles.has('admin') ? null : roles.has('sales_export') ? 'export' : roles.has('sales_domestic') ? 'domestic' : null;
  return { id: user.id, displayName: data?.display_name ?? user.email ?? '', roles, team, active: data?.active ?? false };
}

export const isSales = (me: Me | null) => !!me && (me.roles.has('sales_export') || me.roles.has('sales_domestic') || me.roles.has('sales_manager'));

/** Roles allowed to see production formulas / compound kg: production and planning only (company rule). */
export const canSeeBom = (me: Me | null) =>
  !!me && (['planner', 'production', 'bom_admin'] as Role[]).some(r => me.roles.has(r));
