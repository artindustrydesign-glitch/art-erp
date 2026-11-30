import Link from 'next/link';
import { createServerSupabase } from '@/lib/supabase/server';
import { canSeeBom, getMe, isSales } from '@/lib/me';
import { ROLE_LABEL } from '@/lib/roleLabels';
import { signOut } from '@/lib/auth/actions';
import NavLinks, { type NavItem } from '@/components/NavLinks';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe(await createServerSupabase());
  const items: NavItem[] = [{ href: '/', label: 'หน้าหลัก', icon: 'home' }];
  if (isSales(me)) items.push({ href: '/sales', label: 'ใบสั่งผลิต', icon: 'orders' });
  if (me?.roles.has('planner')) items.push({ href: '/planning/inbox', label: 'กล่องงานวางแผน', icon: 'inbox' });
  if (canSeeBom(me)) items.push({ href: '/master/fg', label: 'ข้อมูลสินค้า (FG)', icon: 'fg' });
  const roles = me ? [...me.roles].filter(r => !(me.roles.has('admin') && r !== 'admin')) : [];

  return (
    <div className="min-h-screen">
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2">
          <Link href="/" className="flex items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-600 font-display text-sm font-bold text-white">ART</span>
            <span className="leading-tight">
              <span className="block font-display text-base font-semibold">ART ERP</span>
              <span className="block text-[11px] text-slate-500">อาร์ตอุตสาหกรรม</span>
            </span>
          </Link>
          <div className="order-3 w-full sm:order-none sm:w-auto sm:flex-1"><NavLinks items={items} /></div>
          <div className="ml-auto flex items-center gap-3">
            <div className="text-right leading-tight">
              <span className="block max-w-[40vw] truncate text-sm font-medium">{me?.displayName}</span>
              <span className="block text-[11px] text-slate-500">{roles.map(r => ROLE_LABEL[r]).join(', ') || 'ยังไม่มีสิทธิ์'}</span>
            </div>
            <form action={signOut}>
              <button className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50" title="ออกจากระบบ">ออก</button>
            </form>
          </div>
        </div>
      </header>
      {children}
    </div>
  );
}
