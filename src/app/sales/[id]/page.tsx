import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createServerSupabase } from '@/lib/supabase/server';
import { getMe } from '@/lib/me';
import { loadBomAndColorContext, loadCustomers, loadDesignList, loadFgCatalog, loadFgRow, loadOrder } from '@/lib/sales/loaders';
import { validateOrder } from '@/lib/sales/validate';
import { btn, Page } from '@/components/ui';
import OrderForm from '../OrderForm';
import OrderView from './OrderView';
import CancelButton from './CancelButton';

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await createServerSupabase();
  const [me, order] = await Promise.all([getMe(db), loadOrder(db, id)]);
  if (!order) notFound();
  const [catalog, designs] = await Promise.all([loadFgCatalog(db), loadDesignList(db)]);
  const editable = order.status === 'draft' && !!me?.team && me.team === order.team;
  const back = { href: '/sales', label: 'ใบสั่งผลิต' };

  if (editable) {
    const [customers, ctx, fg] = await Promise.all([loadCustomers(db), loadBomAndColorContext(db), loadFgRow(db, order.fgCode)]);
    return (
      <Page title="แก้ไขใบสั่งผลิต (ร่าง)" back={back}>
        <OrderForm orderId={order.orderId} customers={customers} catalog={catalog} designs={designs}
          initial={{ customerId: order.customerId, fgCode: order.fgCode, header: order.header, lines: order.lines, returnedReason: order.returnedReason }}
          initialCheck={validateOrder(fg, order.lines, ctx)} />
      </Page>
    );
  }

  const ownerCanCancel = order.status === 'awaiting_due' && me?.team === order.team;
  return (
    <Page title={order.woNo ? `ใบสั่งผลิต ${order.woNo}` : 'ใบสั่งผลิต'} back={back}
      actions={<div className="flex gap-2">
        <Link href={`/sales/${id}/print`} className={btn.plain}>พิมพ์</Link>
        {ownerCanCancel && <CancelButton orderId={id} />}
      </div>}>
      <OrderView order={order} fg={catalog.find(c => c.code === order.fgCode)} designStatus={new Map(designs.map(d => [d.id, d.status]))} />
    </Page>
  );
}
