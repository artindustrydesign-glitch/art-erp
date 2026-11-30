import type { OrderStatus } from '@/lib/sales/types';

const STEPS: { key: OrderStatus; label: string; who: string }[] = [
  { key: 'draft', label: 'ร่าง', who: 'ฝ่ายขาย' },
  { key: 'awaiting_due', label: 'รอวางแผนยืนยันวัน', who: 'ฝ่ายวางแผน' },
  { key: 'awaiting_approval', label: 'รออนุมัติ', who: 'ผู้จัดการขาย' },
  { key: 'released', label: 'ส่งวางแผนแล้ว', who: 'ได้เลข WO' },
];

/** Horizontal progress of an order through the approval flow. */
export default function StatusSteps({ status, notes }: { status: OrderStatus; notes?: Partial<Record<OrderStatus, string>> }) {
  if (status === 'cancelled') return null;
  const at = STEPS.findIndex(s => s.key === status);
  return (
    <ol className="grid grid-cols-4 gap-2 rounded-2xl border border-slate-200 bg-white p-4">
      {STEPS.map((s, i) => {
        const done = i < at || status === 'released';
        const current = i === at && status !== 'released';
        return (
          <li key={s.key} className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${done ? 'bg-emerald-500 text-white' : current ? 'bg-brand-600 text-white ring-4 ring-brand-100' : 'bg-slate-200 text-slate-500'}`}>
                {done ? '✓' : i + 1}
              </span>
              {i < STEPS.length - 1 && <span className={`h-0.5 flex-1 rounded ${done ? 'bg-emerald-400' : 'bg-slate-200'}`} />}
            </div>
            <div className="leading-tight">
              <p className={`text-xs font-semibold sm:text-sm ${current ? 'text-brand-700' : done ? 'text-slate-800' : 'text-slate-400'}`}>{s.label}</p>
              <p className="hidden text-xs text-slate-500 sm:block">{notes?.[s.key] ?? s.who}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
