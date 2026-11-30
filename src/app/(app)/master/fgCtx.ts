import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { loadBomAndColorContext } from '@/lib/sales/loaders';
import type { FgEditProps } from './FgEditForm';

/** BOM context in a serialisable shape for the client-side live preview. */
export async function fgEditCtx(db: SupabaseClient): Promise<FgEditProps['ctx']> {
  const c = await loadBomAndColorContext(db);
  return { settings: c.settings, formulas: [...c.formulas.values()], sf: [...c.sf.values()] };
}

/** fg_master row → string form values. */
export function rowToForm(r: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(r)) {
    if (k === 'ref_customers') out[k] = ((v as string[]) ?? []).join(', ');
    else if (k === 'active') out[k] = v ? 'on' : '';
    else out[k] = v == null ? '' : String(Number.isFinite(Number(v)) && typeof v === 'string' && /^\d+\.\d+$/.test(v) ? Number(v) : v);
  }
  return out;
}
