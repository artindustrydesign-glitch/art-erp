import { createServerSupabase } from '@/lib/supabase/server';
import { getMe } from '@/lib/me';
import { loadCustomers, loadDesignList, loadFgCatalog } from '@/lib/sales/loaders';
import { Page } from '@/components/ui';
import OrderForm from '../OrderForm';

export default async function NewOrder() {
  const db = await createServerSupabase();
  const me = await getMe(db);
  if (!me?.team) return <Page title="เปิดใบสั่งผลิต" back={{ href: '/sales', label: 'ใบสั่งผลิต' }}><p>เฉพาะพนักงานขายทีมส่งออกหรือทีมในประเทศ</p></Page>;
  const [customers, catalog, designs] = await Promise.all([loadCustomers(db), loadFgCatalog(db), loadDesignList(db)]);
  return (
    <Page title="เปิดใบสั่งผลิตใหม่" subtitle="ทำตาม 4 ขั้น แล้วกด “ส่งให้วางแผนยืนยันวัน”" back={{ href: '/sales', label: 'ใบสั่งผลิต' }} wide>
      <OrderForm customers={customers} catalog={catalog} designs={designs} />
    </Page>
  );
}
