import type { SupabaseClient } from '@supabase/supabase-js';

export type Role = 'sales_export' | 'sales_domestic' | 'sales_manager' | 'planner' | 'production' | 'bom_admin' | 'executive' | 'admin';
export interface Me { id: string; displayName: string; roles: Set<Role>; team: 'export' | 'domestic' | null; active: boolean }

/** Current user's profile. Admin is view-only: it sees every page but holds no department role (company rule). */
export async function getMe(supabase: SupabaseClient): Promise<Me | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.schema('core').from('profiles').select('display_name, roles, active').eq('id', user.id).maybeSingle();
  // Deactivated accounts hold no roles (the database refuses them anyway).
  const roles = new Set<Role>((data?.active ? data.roles ?? [] : []) as Role[]);
  const team = roles.has('admin') ? null : roles.has('sales_export') ? 'export' : roles.has('sales_domestic') ? 'domestic' : null;
  return { id: user.id, displayName: data?.display_name ?? user.email ?? '', roles, team, active: data?.active ?? false };
}

export const isAdmin = (me: Me | null) => !!me && me.roles.has('admin');

export const isSales = (me: Me | null) => !!me && (me.roles.has('sales_export') || me.roles.has('sales_domestic') || me.roles.has('sales_manager'));

/** May open the sales pages (sales staff, or admin read-only). Actions still need the sales role or team. */
export const canViewSales = (me: Me | null) => isSales(me) || isAdmin(me);

/** May open the planning inbox (planner, or admin read-only). Confirming due dates still needs the planner role. */
export const canViewPlanning = (me: Me | null) => !!me?.roles.has('planner') || isAdmin(me);

/** Roles allowed to see production formulas / compound kg: production and planning only (company rule), plus admin read-only. */
export const canSeeBom = (me: Me | null) =>
  !!me && (['planner', 'production', 'bom_admin', 'admin'] as Role[]).some(r => me.roles.has(r));
