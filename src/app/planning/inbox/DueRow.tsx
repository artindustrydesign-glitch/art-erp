'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { confirmDue, returnToDraft } from '@/lib/sales/actions';
import { btn, input } from '@/components/ui';

export default function DueRow({ orderId, suggested }: { orderId: string; suggested: string | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [due, setDue] = useState(suggested ?? '');
  const [err, setErr] = useState('');
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input type="date" className={`${input} w-44`} value={due} onChange={e => setDue(e.target.value)} />
      <button className={btn.primary} disabled={pending || !due} onClick={() => start(async () => {
        const r = await confirmDue(orderId, due);
        if (!r.ok) setErr(r.error); else router.refresh();
      })}>ยืนยันวัน</button>
      <button className={btn.plain} disabled={pending} onClick={() => {
        const reason = window.prompt('เหตุผลที่ส่งกลับให้ฝ่ายขาย');
        if (reason) start(async () => {
          const r = await returnToDraft(orderId, reason);
          if (!r.ok) setErr(r.error); else router.refresh();
        });
      }}>ส่งกลับ</button>
      {err && <span className="text-sm text-red-700">{err}</span>}
    </div>
  );
}
