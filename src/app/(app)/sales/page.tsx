import Link from 'next/link';
import { createServerSupabase } from '@/lib/supabase/server';
import { fetchAll } from '@/lib/supabase/fetchAll';
import { loadCustomers } from '@/lib/sales/loaders';
import { canViewSales, getMe } from '@/lib/me';
import { STATUS_LABEL } from '@/lib/sales/status';
import { STATUS_TONE } from '@/lib/sales/statusTone';
import type { OrderStatus } from '@/lib/sales/types';
import { toThaiDate, toThaiDateTime } from '@/lib/thaiDate';
import { btn, Empty, input, Page, Pill, Stat } from '@/components/ui';

type Row = { order_id: string; team: string; status: OrderStatus; wo_no: string | null; pi_no: string | null; mpi_ref: string | null; fg_code: string;
  requested_due_date: string | null; prelim_due_date: string | null; created_at: string; approved_at: string | null; customer_id: string;
  production_order_lines: { rolls_ordered: number }[] };

const FILTERS: { key: string; label: string; match: (r: Row) => boolean }[] = [
  { key: 'open', label: 'ค้างดำเนินการ', match: r => r.status !== 'released' && r.status !== 'cancelled' },
  { key: 'draft', label: STATUS_LABEL.draft, match: r => r.status === 'draft' },
  { key: 'awaiting_due', label: STATUS_LABEL.awaiting_due, match: r => r.status === 'awaiting_due' },
  { key: 'awaiting_approval', label: STATUS_LABEL.awaiting_approval, match: r => r.status === 'awaiting_approval' },
  { key: 'released', label: STATUS_LABEL.released, match: r => r.status === 'released' },
  { key: 'cancelled', label: STATUS_LABEL.cancelled, match: r => r.status === 'cancelled' },
  { key: 'all', label: 'ทั้งหมด', match: () => true },
];

export default async function SalesList({ searchParams }: { searchParams: Promise<{ s?: string; team?: string; q?: string }> }) {
  const sp = await searchParams;
  const db = await createServerSupabase();
  const me = await getMe(db);
  if (!canViewSales(me)) return <Page title="ใบสั่งผลิต"><Empty title="หน้านี้สำหรับฝ่ายขาย" /></Page>;
  const s = sp.s ?? 'open';
  const team = sp.team ?? me!.team ?? 'all';
  const q = (sp.q ?? '').trim().toLowerCase();

  // customers live in another schema, which PostgREST cannot embed: join in code.
  const [rows, customers] = await Promise.all([
    fetchAll<Row>((a, b) => db.schema('sales').from('production_orders')
      .select('order_id, team, status, wo_no, pi_no, mpi_ref, fg_code, requested_due_date, prelim_due_date, created_at, approved_at, customer_id, production_order_lines(rolls_ordered)')
      .order('created_at', { ascending: false }).range(a, b) as never),
    loadCustomers(db),
  ]);
  const customerName = new Map(customers.map(c => [c.customerId, c.name]));
  const inTeam = rows.filter(r => team === 'all' || r.team === team);
  const searched = q
    ? inTeam.filter(r => [customerName.get(r.customer_id), r.pi_no, r.mpi_ref, r.wo_no, r.fg_code].some(v => v?.toLowerCase().includes(q)))
    : inTeam;
  const shown = searched.filter((FILTERS.find(f => f.key === s) ?? FILTERS[0]).match);
  const thisMonth = toThaiDateTime(new Date().toISOString(), { dateOnly: true }).slice(3);
  const count = (st: OrderStatus) => inTeam.filter(r => r.status === st).length;
  const releasedThisMonth = inTeam.filter(r => r.status === 'released' && r.approved_at && toThaiDateTime(r.approved_at, { dateOnly: true }).slice(3) === thisMonth).length;
  const href = (o: Record<string, string>) => `?${new URLSearchParams({ s, team, ...(q ? { q } : {}), ...o })}`;
  const rolls = (r: Row) => r.production_order_lines.reduce((a, l) => a + l.rolls_ordered, 0);
  const due = (r: Row) => (r.prelim_due_date ? toThaiDate(r.prelim_due_date) : r.requested_due_date ? `${toThaiDate(r.requested_due_date)} (ขอ)` : '–');

  return (
    <Page title="ใบสั่งผลิต" subtitle="เปิดใบสั่งผลิต ติดตามสถานะ และพิมพ์ใบสั่ง"
      actions={me!.team ? <Link href="/sales/new" className={btn.primary}>+ เปิดใบสั่งผลิต</Link> : undefined}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="ร่าง" value={count('draft')} href={href({ s: 'draft' })} active={s === 'draft'} />
        <Stat label="รอวางแผนยืนยันวัน" value={count('awaiting_due')} tone="warn" href={href({ s: 'awaiting_due' })} active={s === 'awaiting_due'} />
        <Stat label="รอผู้จัดการอนุมัติ" value={count('awaiting_approval')} tone="info" href={href({ s: 'awaiting_approval' })} active={s === 'awaiting_approval'} />
        <Stat label="ส่งวางแผนแล้ว (เดือนนี้)" value={releasedThisMonth} tone="ok" href={href({ s: 'released' })} active={s === 'released'} />
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-center">
        <form className="flex-1" action="/sales">
          <input type="hidden" name="s" value={s} /><input type="hidden" name="team" value={team} />
          <input name="q" defaultValue={sp.q ?? ''} placeholder="ค้นหา ลูกค้า / PI / MPI / WO / FG" className={input} />
        </form>
        <div className="flex rounded-xl bg-slate-100 p-1 text-sm">
          {[['all', 'ทุกทีม'], ['export', 'ส่งออก'], ['domestic', 'ในประเทศ']].map(([k, l]) => (
            <Link key={k} href={href({ team: k })} className={`rounded-lg px-3 py-1.5 font-medium ${team === k ? 'bg-white text-ink shadow-sm' : 'text-slate-500'}`}>{l}</Link>
          ))}
        </div>
      </div>

      <nav className="-mt-1 flex gap-2 overflow-x-auto pb-1 text-sm">
        {FILTERS.map(f => (
          <Link key={f.key} href={href({ s: f.key })}
            className={`shrink-0 rounded-full border px-3 py-1.5 font-medium ${s === f.key ? 'border-ink bg-ink text-white' : 'border-slate-300 bg-white text-slate-600 hover:border-slate-400'}`}>
            {f.label} <span className="opacity-60">{searched.filter(f.match).length}</span>
          </Link>
        ))}
      </nav>

      {shown.length === 0 ? (
        <Empty title={q ? `ไม่พบใบสั่งผลิตที่ตรงกับ "${sp.q}"` : 'ยังไม่มีใบสั่งผลิตในหมวดนี้'}>
          {me!.team && !q && 'กด "+ เปิดใบสั่งผลิต" เพื่อเริ่ม'}
        </Empty>
      ) : (
        <>
          {/* desktop table */}
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white md:block">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
                <tr><th className="px-4 py-3">เลขที่</th><th className="px-4 py-3">ลูกค้า</th><th className="px-4 py-3">PI</th><th className="px-4 py-3">FG</th>
                  <th className="px-4 py-3 text-right">ม้วน</th><th className="px-4 py-3">นัดส่ง</th><th className="px-4 py-3">สถานะ</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shown.map(r => (
                  <tr key={r.order_id} className="group hover:bg-brand-50/40">
                    <td className="px-4 py-3">
                      <Link href={`/sales/${r.order_id}`} className="font-display font-semibold text-ink group-hover:text-brand-700">{r.wo_no ?? 'ยังไม่ออก WO'}</Link>
                      <span className="block text-xs text-slate-500">{toThaiDateTime(r.created_at, { dateOnly: true })} · {r.team === 'export' ? 'ส่งออก' : 'ในประเทศ'}</span>
                    </td>
                    <td className="px-4 py-3 font-medium">{customerName.get(r.customer_id)}</td>
                    <td className="px-4 py-3 text-slate-600">{r.pi_no ?? '–'}{r.mpi_ref && <span className="block text-xs text-slate-400">{r.mpi_ref}</span>}</td>
                    <td className="px-4 py-3 text-slate-600">{r.fg_code}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{rolls(r).toLocaleString('th-TH')}</td>
                    <td className="px-4 py-3 text-slate-600">{due(r)}</td>
                    <td className="px-4 py-3"><Pill tone={STATUS_TONE[r.status]} dot>{STATUS_LABEL[r.status]}</Pill></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* mobile cards */}
          <div className="flex flex-col gap-2 md:hidden">
            {shown.map(r => (
              <Link key={r.order_id} href={`/sales/${r.order_id}`} className="rounded-2xl border border-slate-200 bg-white p-4 active:bg-slate-50">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-display font-semibold">{r.wo_no ?? 'ยังไม่ออก WO'}</span>
                  <Pill tone={STATUS_TONE[r.status]} dot>{STATUS_LABEL[r.status]}</Pill>
                </div>
                <p className="mt-1 font-medium">{customerName.get(r.customer_id)}</p>
                <p className="text-sm text-slate-500">{[r.pi_no, r.fg_code, `${rolls(r).toLocaleString('th-TH')} ม้วน`, `นัด ${due(r)}`].filter(Boolean).join(' · ')}</p>
              </Link>
            ))}
          </div>
        </>
      )}
    </Page>
  );
}
