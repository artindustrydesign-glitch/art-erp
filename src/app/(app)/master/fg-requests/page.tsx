import Link from 'next/link';
import { createServerSupabase } from '@/lib/supabase/server';
import { loadCustomers } from '@/lib/sales/loaders';
import { getMe } from '@/lib/me';
import { toThaiDateTime } from '@/lib/thaiDate';
import { Card, Page, Pill } from '@/components/ui';
import RejectButton from './RejectButton';

export default async function FgRequests() {
  const db = await createServerSupabase();
  const [{ data: reqs }, customers, me] = await Promise.all([
    db.schema('core').from('fg_requests').select('*').order('created_at', { ascending: false }).limit(200), loadCustomers(db), getMe(db),
  ]);
  const name = new Map(customers.map(c => [c.customerId, c.name]));
  const isAdmin = !!me?.roles.has('bom_admin');
  const tone = { open: 'warn', done: 'ok', rejected: 'bad' } as const;
  const label = { open: 'รอดำเนินการ', done: 'สร้างแล้ว', rejected: 'ไม่อนุมัติ' } as const;
  return (
    <Page title="คำขอเปิด FG ใหม่" back={{ href: '/master/fg', label: 'ข้อมูลสินค้า (FG)' }}>
      <Card>
        {(reqs ?? []).length === 0 && <p className="text-sm text-slate-500">ยังไม่มีคำขอ</p>}
        {(reqs ?? []).map(r => (
          <div key={r.request_id} className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-sm first:border-0 first:pt-0">
            <div>
              <Pill tone={tone[r.status as keyof typeof tone]}>{label[r.status as keyof typeof label]}</Pill>{' '}
              <span className="font-medium">{r.width_input}x{Number(r.thickness_mm).toFixed(2)}x{Number(r.length)}{r.length_uom} | {r.emboss_front}/{r.emboss_back} | {r.core_spec}</span>
              <span className="block text-slate-500">{name.get(r.customer_id) ?? '–'} · {toThaiDateTime(r.created_at, { dateOnly: true })}{r.note ? ` · ${r.note}` : ''}{r.fg_code ? ` · ${r.fg_code}` : ''}</span>
            </div>
            {isAdmin && r.status === 'open' && (
              <div className="flex gap-2">
                <Link href={`/master/fg-requests/${r.request_id}`} className="rounded-lg bg-red-700 px-3 py-2 text-sm font-medium text-white">สร้าง FG</Link>
                <RejectButton requestId={r.request_id} />
              </div>
            )}
          </div>
        ))}
      </Card>
    </Page>
  );
}
