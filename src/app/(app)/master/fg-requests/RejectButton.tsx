'use client';
import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { rejectFgRequest } from '@/lib/bom/actions';
import { btn } from '@/components/ui';

export default function RejectButton({ requestId }: { requestId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return <button className={btn.plain} disabled={pending} onClick={() => {
    const reason = window.prompt('เหตุผลที่ไม่อนุมัติ');
    if (reason) start(async () => { const r = await rejectFgRequest(requestId, reason); if (!r.ok) alert(r.error); router.refresh(); });
  }}>ไม่อนุมัติ</button>;
}
