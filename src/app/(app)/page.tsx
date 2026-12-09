import Link from 'next/link';
import { createServerSupabase } from '@/lib/supabase/server';
import { fetchAll } from '@/lib/supabase/fetchAll';
import { canSeeBom, canViewPlanning, canViewSales, getMe, isAdmin } from '@/lib/me';
import { Note, Page } from '@/components/ui';
import { NavIcon, type NavItem } from '@/components/NavLinks';

function Tile({ href, icon, title, text, badge }: { href: string; icon: NavItem['icon']; title: string; text: string; badge?: string }) {
  return (
    <Link href={href} className="group flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-md">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700"><NavIcon name={icon} className="h-6 w-6" /></span>
      <span className="flex-1">
        <span className="flex items-center gap-2 font-display text-lg font-semibold">{title}
          {badge && <span className="rounded-full bg-brand-600 px-2 py-0.5 font-sans text-xs font-semibold text-white">{badge}</span>}
        </span>
        <span className="block text-sm text-slate-500">{text}</span>
      </span>
      <span className="self-center text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600">›</span>
    </Link>
  );
}

export default async function Home() {
  const db = await createServerSupabase();
  const me = await getMe(db);
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
  const greet = hour < 12 ? 'สวัสดีตอนเช้า' : hour < 17 ? 'สวัสดีตอนบ่าย' : 'สวัสดีตอนเย็น';

  let mine = { draft: 0, approve: 0, due: 0 };
  if (canViewSales(me) || canViewPlanning(me)) {
    const rows = await fetchAll<{ status: string; team: string }>((a, b) => db.schema('sales').from('production_orders').select('status, team').in('status', ['draft', 'awaiting_due', 'awaiting_approval']).range(a, b));
    mine = {
      draft: rows.filter(r => r.status === 'draft' && (!me?.team || r.team === me.team)).length,
      approve: rows.filter(r => r.status === 'awaiting_approval').length,
      due: rows.filter(r => r.status === 'awaiting_due').length,
    };
  }

  return (
    <Page title={`${greet} ${me?.displayName ?? ''}`} subtitle={new Date().toLocaleDateString('th-TH', { timeZone: 'Asia/Bangkok', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}>
      {isAdmin(me) && <Note title="บัญชีผู้ดูแลระบบดูได้ทุกหน้า แต่ทำรายการแทนฝ่ายอื่นไม่ได้">ถ้าต้องอนุมัติ ยืนยันวันนัด หรือแก้ FG แทน ให้เพิ่มบทบาทนั้นให้บัญชีนี้ก่อน · การเปิดหรือแก้ใบสั่งของทีมขายต้องใช้บัญชีพนักงานขาย</Note>}
      {me && !me.roles.size && <Note title="บัญชีนี้ยังไม่ได้รับสิทธิ์ใช้งาน">ให้ผู้ดูแลระบบกำหนดบทบาทก่อน</Note>}
      <div className="grid gap-3 md:grid-cols-2">
        {me?.team && <Tile href="/sales/new" icon="orders" title="เปิดใบสั่งผลิตใหม่" text="เลือกลูกค้าและสเปค ระบบเลือก FG ให้อัตโนมัติ" />}
        {canViewSales(me) && <Tile href="/sales" icon="orders" title="ใบสั่งผลิต" text="ติดตามสถานะ แก้ไขร่าง และพิมพ์ใบสั่งผลิต"
          badge={me!.roles.has('sales_manager') && mine.approve ? `รออนุมัติ ${mine.approve}` : mine.draft ? `ร่าง ${mine.draft}` : undefined} />}
        {canViewPlanning(me) && <Tile href="/planning/inbox" icon="inbox" title="กล่องงานฝ่ายวางแผน" text="ยืนยันวันนัด และดู WO ที่ส่งมา" badge={mine.due ? `รอยืนยัน ${mine.due}` : undefined} />}
        {canSeeBom(me) && <Tile href="/master/fg" icon="fg" title="ข้อมูลสินค้า (FG)" text="สเปค สูตร และสถานะ BOM ของ FG ทั้งหมด" />}
      </div>
    </Page>
  );
}
