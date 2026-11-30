import Link from 'next/link';
import { createServerSupabase } from '@/lib/supabase/server';

export default async function Home() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: profile } = await supabase.schema('core').from('profiles').select('display_name, roles').eq('id', user!.id).maybeSingle();

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-semibold">สวัสดี {profile?.display_name ?? user?.email}</h1>
      {!profile && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">
          บัญชีนี้ยังไม่ได้รับสิทธิ์ใช้งาน ให้ผู้ดูแลระบบกำหนดบทบาทก่อน
        </p>
      )}
      <nav className="grid gap-2 sm:grid-cols-2">
        <Link href="/master/fg" className="rounded-xl border border-slate-200 bg-white p-4 hover:border-slate-400">
          <span className="font-medium">ข้อมูลสินค้า (FG)</span>
          <span className="block text-sm text-slate-500">สเปคและสถานะ BOM ของ FG ทั้งหมด</span>
        </Link>
      </nav>
    </main>
  );
}
