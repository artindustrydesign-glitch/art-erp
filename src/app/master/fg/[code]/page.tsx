import { notFound } from 'next/navigation';
import { createServerSupabase } from '@/lib/supabase/server';
import { canSeeBom, getMe } from '@/lib/me';
import { fgSpecText } from '@/lib/bom/specText';
import { Page } from '@/components/ui';
import FgEditForm from '../../FgEditForm';
import { fgEditCtx, rowToForm } from '../../fgCtx';

export default async function FgEdit({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const db = await createServerSupabase();
  const [{ data: row }, me, ctx] = await Promise.all([
    db.schema('core').from('fg_master').select('*').eq('fg_code', code).maybeSingle(), getMe(db), fgEditCtx(db),
  ]);
  if (!row) notFound();
  if (!canSeeBom(me)) return <Page title="ข้อมูลสินค้า (FG)" back={{ href: '/', label: 'หน้าหลัก' }}><p>หน้านี้สำหรับฝ่ายวางแผน ฝ่ายผลิต และผู้ดูแล BOM</p></Page>;
  const canEdit = !!me?.roles.has('bom_admin');
  return (
    <Page title={`${code} · ${fgSpecText(row)}`} back={{ href: '/master/fg', label: 'ข้อมูลสินค้า (FG)' }}>
      {row.backing_note && <p className="text-sm text-amber-800">ข้อมูลพื้นหลังเดิม (หลายชั้น): {row.backing_note}</p>}
      <FgEditForm mode={{ kind: 'edit', code }} initial={rowToForm(row)} ctx={ctx} canEdit={canEdit} />
    </Page>
  );
}
