'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { cancelOrder } from '@/lib/sales/actions';
import { btn } from '@/components/ui';

export default function CancelButton({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState('');
  return (
    <div className="flex flex-col gap-1">
      <button className={btn.danger} disabled={pending} onClick={() => {
        const reason = window.prompt('เหตุผลที่ยกเลิก');
        if (reason) start(async () => {
          const r = await cancelOrder(orderId, reason);
          if (!r.ok) setErr(r.error); else router.refresh();
        });
      }}>ยกเลิกใบสั่ง</button>
      {err && <span className="text-sm text-red-700">{err}</span>}
    </div>
  );
}
