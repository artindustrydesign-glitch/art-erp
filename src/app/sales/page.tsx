import Link from 'next/link';
import { createServerSupabase } from '@/lib/supabase/server';
import { fetchAll } from '@/lib/supabase/fetchAll';
import { loadCustomers } from '@/lib/sales/loaders';
import { getMe, isSales } from '@/lib/me';
import { STATUS_LABEL } from '@/lib/sales/status';
import { STATUS_TONE } from '@/lib/sales/statusTone';
import type { OrderStatus } from '@/lib/sales/types';
import { toThaiDate, toThaiDateTime } from '@/lib/thaiDate';
import { btn, Page, Pill } from '@/components/ui';

type Row = { order_id: string; team: string; status: OrderStatus; wo_no: string | null; pi_no: string | null; fg_code: string;
  requested_due_date: string | null; prelim_due_date: string | null; created_at: string; customer_id: string;
  production_order_lines: { rolls_ordered: number }[] };

export default async function SalesList({ searchParams }: { searchParams: Promise<{ s?: string; team?: string }> }) {
  const { s = 'open', team: teamParam } = await searchParams;
  const db = await createServerSupabase();
  const me = await getMe(db);
  if (!isSales(me)) return <Page title="ใบสั่งผลิต"><p>หน้านี้สำหรับฝ่ายขาย</p></Page>;
  const team = teamParam ?? me!.team ?? 'all';

  // customers live in another schema, which PostgREST cannot embed: join in code.
  const [rows, customers] = await Promise.all([
    fetchAll<Row>((a, b) => db.schema('sales').from('production_orders')
      .select('order_id, team, status, wo_no, pi_no, fg_code, requested_due_date, prelim_due_date, created_at, customer_id, production_order_lines(rolls_ordered)')
      .order('created_at', { ascending: false }).range(a, b) as never),
    loadCustomers(db),
  ]);
  const customerName = new Map(customers.map(c => [c.customerId, c.name]));
  const inTeam = rows.filter(r => team === 'all' || r.team === team);
  const counts = (st: OrderStatus) => inTeam.filter(r => r.status === st).length;
  const FILTERS: [string, string, (r: Row) => boolean][] = [
    ['open', 'ค้างดำเนินการ', r => r.status !== 'released' && r.status !== 'cancelled'],
    ['draft', `ร่าง (${counts('draft')})`, r => r.status === 'draft'],
    ['awaiting_due', `รอวางแผนยืนยันวัน (${counts('awaiting_due')})`, r => r.status === 'awaiting_due'],
    ['awaiting_approval', `รออนุมัติ (${counts('awaiting_approval')})`, r => r.status === 'awaiting_approval'],
    ['released', `ส่งวางแผนแล้ว (${counts('released')})`, r => r.status === 'released'],
    ['all', 'ทั้งหมด', () => true],
  ];
  const shown = inTeam.filter(FILTERS.find(f => f[0] === s)?.[2] ?? (() => true));
  const q = (o: Record<string, string>) => `?${new URLSearchParams({ s, team, ...o })}`;

  return (
    <Page title="ใบสั่งผลิต" back={{ href: '/', label: 'หน้าหลัก' }}
      actions={me!.team ? <Link href="/sales/new" className={btn.primary}>+ เปิดใบสั่งผลิต</Link> : undefined}>
      <nav className="flex flex-wrap gap-2 text-sm">
        {[['all', 'ทุกทีม'], ['export', 'ทีมส่งออก'], ['domestic', 'ทีมในประเทศ']].map(([k, l]) => (
          <Link key={k} href={q({ team: k })} className={`rounded-full border px-3 py-1 ${team === k ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white'}`}>{l}</Link>
        ))}
        <span className="mx-1 text-slate-300">|</span>
        {FILTERS.map(([k, l]) => (
          <Link key={k} href={q({ s: k })} className={`rounded-full border px-3 py-1 ${s === k ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white'}`}>{l}</Link>
        ))}
      </nav>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr><th className="px-3 py-2">WO / สร้างเมื่อ</th><th className="px-3 py-2">ลูกค้า</th><th className="px-3 py-2">PI</th><th className="px-3 py-2">FG</th>
              <th className="px-3 py-2 text-right">ม้วน</th><th className="px-3 py-2">นัดส่ง</th><th className="px-3 py-2">สถานะ</th></tr>
          </thead>
          <tbody>
            {shown.map(r => (
              <tr key={r.order_id} className="border-t border-slate-100 hover:bg-slate-50">
                <td className="px-3 py-2"><Link href={`/sales/${r.order_id}`} className="font-medium text-red-800 underline-offset-2 hover:underline">{r.wo_no ?? 'ยังไม่ออก WO'}</Link>
                  <span className="block text-xs text-slate-500">{toThaiDateTime(r.created_at, { dateOnly: true })} · {r.team === 'export' ? 'ส่งออก' : 'ในประเทศ'}</span></td>
                <td className="px-3 py-2">{customerName.get(r.customer_id)}</td>
                <td className="px-3 py-2">{r.pi_no}</td>
                <td className="px-3 py-2">{r.fg_code}</td>
                <td className="px-3 py-2 text-right tabular-nums">{r.production_order_lines.reduce((a, l) => a + l.rolls_ordered, 0).toLocaleString('th-TH')}</td>
                <td className="px-3 py-2">{r.prelim_due_date ? toThaiDate(r.prelim_due_date) : r.requested_due_date ? `${toThaiDate(r.requested_due_date)} (ขอ)` : '–'}</td>
                <td className="px-3 py-2"><Pill tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Pill></td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && <p className="p-6 text-center text-slate-500">ไม่มีใบสั่งผลิตในหมวดนี้</p>}
      </div>
    </Page>
  );
}
