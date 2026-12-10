'use client';

import Link from 'next/link';

/** Shown instead of the bare "Application error" page when a page fails to load. The digest finds the line in the server log. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 px-4 py-16">
      <h1 className="text-2xl font-semibold">เปิดหน้านี้ไม่สำเร็จ</h1>
      <p className="text-slate-600">ระบบทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง ถ้ายังเป็นอยู่ ส่งภาพหน้านี้ให้ผู้ดูแลระบบ</p>
      {error.digest && <p className="rounded-xl bg-slate-100 px-3 py-2 font-mono text-sm text-slate-600">รหัสข้อผิดพลาด: {error.digest}</p>}
      <div className="flex gap-2">
        <button onClick={reset} className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700">ลองใหม่</button>
        <Link href="/" className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">กลับหน้าหลัก</Link>
      </div>
    </main>
  );
}
