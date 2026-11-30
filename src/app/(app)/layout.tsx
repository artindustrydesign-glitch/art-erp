import { createServerSupabase } from '@/lib/supabase/server';
import { getMe } from '@/lib/me';
import { buildNav } from '@/lib/nav';
import { ROLE_LABEL } from '@/lib/roleLabels';
import { signOut } from '@/lib/auth/actions';
import Sidebar from '@/components/NavLinks';

/** First letter for the avatar, skipping Thai leading vowels (เ แ โ ใ ไ). */
function initial(name: string | undefined): string {
  const t = (name ?? '').trim().replace(/^[เแโใไ]+/, '');
  return t.charAt(0) || '?';
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe(await createServerSupabase());
  const roles = me ? [...me.roles] : [];
  const user = (
    <div className="flex items-center gap-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-50 font-display text-sm font-semibold text-brand-700">
        {initial(me?.displayName)}
      </span>
      <div className="min-w-0 flex-1 leading-tight">
        <span className="block truncate text-sm font-medium">{me?.displayName}</span>
        <span className="block truncate text-[11px] text-slate-500">{roles.map(r => ROLE_LABEL[r]).join(', ') || 'ยังไม่มีสิทธิ์'}</span>
      </div>
      <form action={signOut}>
        <button className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 hover:bg-slate-50" title="ออกจากระบบ">ออก</button>
      </form>
    </div>
  );

  return (
    <div className="min-h-screen">
      <Sidebar sections={buildNav(me)} user={user} />
      <div className="lg:pl-64 print:pl-0">{children}</div>
    </div>
  );
}
