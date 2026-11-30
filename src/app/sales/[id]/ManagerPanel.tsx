'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { approveOrder, returnToDraft } from '@/lib/sales/actions';
import { btn, Card, Note } from '@/components/ui';

export default function ManagerPanel({ orderId, checks }: { orderId: string; checks: { label: string; ok: boolean; detail?: string }[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ tone: 'bad' | 'info'; text: string } | null>(null);
  const allOk = checks.every(c => c.ok);
  return (
    <Card title="อนุมัติใบสั่งผลิต">
      <ul className="flex flex-col gap-1 text-sm">
        {checks.map(c => (
          <li key={c.label} className={c.ok ? 'text-green-800' : 'text-red-800'}>{c.ok ? '✓' : '✗'} {c.label}{c.detail ? `: ${c.detail}` : ''}</li>
        ))}
      </ul>
      {msg && <Note tone={msg.tone}>{msg.text}</Note>}
      <div className="flex flex-wrap gap-2">
        <button className={btn.primary} disabled={pending || !allOk} onClick={() => start(async () => {
          const r = await approveOrder(orderId);
          if (!r.ok) return setMsg({ tone: 'bad', text: r.error });
          setMsg({ tone: 'info', text: `อนุมัติแล้ว เลขที่ ${r.woNo}` });
          router.refresh();
        })}>อนุมัติและออกเลข WO</button>
        <button className={btn.plain} disabled={pending} onClick={() => {
          const reason = window.prompt('เหตุผลที่ส่งกลับให้ฝ่ายขายแก้ไข');
          if (reason) start(async () => {
            const r = await returnToDraft(orderId, reason);
            if (!r.ok) setMsg({ tone: 'bad', text: r.error }); else router.refresh();
          });
        }}>ส่งกลับแก้ไข</button>
      </div>
    </Card>
  );
}
