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
import ManagerPanel from './ManagerPanel';
import StatusSteps from './StatusSteps';
import { STATUS_LABEL } from '@/lib/sales/status';
import { STATUS_TONE } from '@/lib/sales/statusTone';
import { Pill } from '@/components/ui';
import { toThaiDate } from '@/lib/thaiDate';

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
      <Page title="แก้ไขใบสั่งผลิต" subtitle={<>สถานะ <Pill tone="mute" dot>ร่าง</Pill> · {order.customerName}</>} back={back} wide>
        <OrderForm orderId={order.orderId} customers={customers} catalog={catalog} designs={designs}
          initial={{ customerId: order.customerId, fgCode: order.fgCode, header: order.header, lines: order.lines, returnedReason: order.returnedReason }}
          initialCheck={validateOrder(fg, order.lines, ctx)} />
      </Page>
    );
  }

  const ownerCanCancel = order.status === 'awaiting_due' && me?.team === order.team;
  let managerChecks: { label: string; ok: boolean; detail?: string }[] | null = null;
  if (order.status === 'awaiting_approval' && me?.roles.has('sales_manager')) {
    const [ctx, fg] = await Promise.all([loadBomAndColorContext(db), loadFgRow(db, order.fgCode)]);
    const check = validateOrder(fg, order.lines, ctx);
    const badLines = check.lines.filter(l => l.errors.length).map(l => `รายการที่ ${l.lineNo}: ${l.errors[0]}`);
    managerChecks = [
      { label: 'FG คำนวณ BOM ได้', ok: check.orderErrors.length === 0, detail: check.orderErrors[0] },
      { label: 'ลายทุกรายการถูกต้อง', ok: badLines.length === 0, detail: badLines[0] },
      { label: 'วางแผนยืนยันวันนัดเบื้องต้น', ok: !!order.prelimDueDate, detail: order.prelimDueDate ? toThaiDate(order.prelimDueDate) : undefined },
    ];
  }
  return (
    <Page title={order.woNo ?? 'ใบสั่งผลิต'} subtitle={<span className="inline-flex items-center gap-2"><Pill tone={STATUS_TONE[order.status]} dot>{STATUS_LABEL[order.status]}</Pill>{order.customerName}{order.header.piNo ? ` · ${order.header.piNo}` : ''}</span>} back={back}
      actions={<div className="flex gap-2">
        <Link href={`/sales/${id}/print`} className={btn.plain}>พิมพ์</Link>
        {ownerCanCancel && <CancelButton orderId={id} />}
      </div>}>
      <StatusSteps status={order.status} notes={{ awaiting_approval: order.prelimDueDate ? `นัด ${toThaiDate(order.prelimDueDate)}` : undefined, released: order.woNo ?? undefined }} />
      {managerChecks && <ManagerPanel orderId={id} checks={managerChecks} />}
      <OrderView order={order} fg={catalog.find(c => c.code === order.fgCode)} designStatus={new Map(designs.map(d => [d.id, d.status]))} />
    </Page>
  );
}
