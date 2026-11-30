import { notFound } from 'next/navigation';
import { createServerSupabase } from '@/lib/supabase/server';
import { getMe } from '@/lib/me';
import { Page } from '@/components/ui';
import FgEditForm from '../../FgEditForm';
import { fgEditCtx } from '../../fgCtx';

export default async function CreateFromRequest({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await createServerSupabase();
  const [{ data: r }, me, ctx] = await Promise.all([
    db.schema('core').from('fg_requests').select('*').eq('request_id', id).maybeSingle(), getMe(db), fgEditCtx(db),
  ]);
  if (!r) notFound();
  const { data: cust } = r.customer_id ? await db.schema('core').from('customers').select('name').eq('customer_id', r.customer_id).maybeSingle() : { data: null };
  const initial: Record<string, string> = {
    width_input: r.width_input, thickness_mm: String(Number(r.thickness_mm)), length: String(Number(r.length)), length_uom: r.length_uom,
    set_length_yd: '', emboss_front: r.emboss_front ?? '', emboss_back: r.emboss_back ?? '', core_spec: r.core_spec ?? '',
    ref_customers: cust?.name ?? '', active: 'on', bk_formula_code: 'BK-01', cl_formula_code: 'CL-01',
  };
  return (
    <Page title="สร้าง FG จากคำขอ" back={{ href: '/master/fg-requests', label: 'คำขอเปิด FG ใหม่' }}>
      <FgEditForm mode={{ kind: 'create', requestId: id }} initial={initial} ctx={ctx} canEdit={!!me?.roles.has('bom_admin')} />
    </Page>
  );
}
