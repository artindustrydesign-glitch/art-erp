import Link from 'next/link';
import { createServerSupabase } from '@/lib/supabase/server';
import { fetchAll } from '@/lib/supabase/fetchAll';
import { canViewPlanning, getMe } from '@/lib/me';
import { loadCustomers } from '@/lib/sales/loaders';
import { toThaiDate } from '@/lib/thaiDate';
import { Card, Page } from '@/components/ui';
import DueRow from './DueRow';

type Row = { order_id: string; status: string; wo_no: string | null; pi_no: string | null; fg_code: string; customer_id: string;
  requested_due_date: string | null; prelim_due_date: string | null; approved_at: string | null; production_order_lines: { rolls_ordered: number }[] };

export default async function PlanningInbox() {
  const db = await createServerSupabase();
  const me = await getMe(db);
  if (!canViewPlanning(me)) return <Page title="กล่องงานฝ่ายวางแผน"><p>หน้านี้สำหรับฝ่ายวางแผน</p></Page>;
  const [rows, customers] = await Promise.all([
    fetchAll<Row>((a, b) => db.schema('sales').from('production_orders')
      .select('order_id, status, wo_no, pi_no, fg_code, customer_id, requested_due_date, prelim_due_date, approved_at, production_order_lines(rolls_ordered)')
      .in('status', ['awaiting_due', 'released']).order('created_at').range(a, b) as never),
    loadCustomers(db),
  ]);
  const name = new Map(customers.map(c => [c.customerId, c.name]));
  const rolls = (r: Row) => r.production_order_lines.reduce((a, l) => a + l.rolls_ordered, 0).toLocaleString('th-TH');
  const waiting = rows.filter(r => r.status === 'awaiting_due');
  const released = rows.filter(r => r.status === 'released').sort((a, b) => (b.approved_at ?? '').localeCompare(a.approved_at ?? ''));

  return (
    <Page title="กล่องงานฝ่ายวางแผน" back={{ href: '/', label: 'หน้าหลัก' }}>
      <Card title={`รอยืนยันวันนัด (${waiting.length})`}>
        {waiting.length === 0 && <p className="text-sm text-slate-500">ไม่มีใบสั่งรอยืนยันวัน</p>}
        {waiting.map(r => (
          <div key={r.order_id} className="flex flex-col gap-2 border-t border-slate-100 pt-3 first:border-0 first:pt-0">
            <div className="text-sm">
              <Link href={`/sales/${r.order_id}`} className="font-medium text-red-800 hover:underline">{name.get(r.customer_id)} · {r.pi_no ?? 'ไม่มี PI'}</Link>
              <span className="text-slate-500"> · {r.fg_code} · {rolls(r)} ม้วน · ลูกค้าต้องการ {r.requested_due_date ? toThaiDate(r.requested_due_date) : '–'}</span>
            </div>
            {me!.roles.has('planner') && <DueRow orderId={r.order_id} suggested={r.requested_due_date} />}
          </div>
        ))}
      </Card>
      <Card title={`ใบสั่งผลิตที่ส่งมาแล้ว (${released.length})`}>
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-slate-500"><tr><th className="p-2">WO</th><th className="p-2">ลูกค้า</th><th className="p-2">FG</th><th className="p-2 text-right">ม้วน</th><th className="p-2">วันนัด</th><th /></tr></thead>
          <tbody>
            {released.map(r => (
              <tr key={r.order_id} className="border-t border-slate-100">
                <td className="p-2 font-medium">{r.wo_no}</td><td className="p-2">{name.get(r.customer_id)}</td><td className="p-2">{r.fg_code}</td>
                <td className="p-2 text-right tabular-nums">{rolls(r)}</td><td className="p-2">{r.prelim_due_date ? toThaiDate(r.prelim_due_date) : '–'}</td>
                <td className="p-2"><Link href={`/planning/wo/${r.order_id}`} className="text-red-800 hover:underline">ดู BOM</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </Page>
  );
}
