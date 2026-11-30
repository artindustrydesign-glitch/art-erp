'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createBrowserSupabase } from '@/lib/supabase/client';
import { btn, input, label } from '@/components/ui';

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    const { error } = await createBrowserSupabase().auth.signInWithPassword({ email: String(form.get('email')), password: String(form.get('password')) });
    setBusy(false);
    if (error) return setError('อีเมลหรือรหัสผ่านไม่ถูกต้อง');
    router.replace('/');
    router.refresh();
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[radial-gradient(ellipse_at_top,_#fbe3e1,_#eef1f4_60%)] px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-600 font-display text-lg font-bold text-white shadow-lg shadow-brand-600/30">ART</span>
          <div>
            <h1 className="text-2xl font-semibold">ART ERP</h1>
            <p className="text-sm text-slate-500">บริษัท อาร์ตอุตสาหกรรม จำกัด</p>
          </div>
        </div>
        <form onSubmit={onSubmit} className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-900/5">
          <label className={label}>อีเมล<input name="email" type="email" required autoComplete="email" className={input} /></label>
          <label className={label}>รหัสผ่าน<input name="password" type="password" required autoComplete="current-password" className={input} /></label>
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <button disabled={busy} className={btn.primary}>{busy ? 'กำลังเข้าสู่ระบบ…' : 'เข้าสู่ระบบ'}</button>
          <p className="text-center text-xs text-slate-500">ลืมรหัสผ่าน หรือยังไม่มีบัญชี ติดต่อผู้ดูแลระบบ</p>
        </form>
      </div>
    </main>
  );
}
