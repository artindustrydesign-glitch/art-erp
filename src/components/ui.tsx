import Link from 'next/link';
import type { ReactNode } from 'react';

export function Page({ title, back, actions, children }: { title: string; back?: { href: string; label: string }; actions?: ReactNode; children: ReactNode }) {
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          {back && <Link href={back.href} className="text-sm text-slate-500">← {back.label}</Link>}
          <h1 className="text-2xl font-semibold">{title}</h1>
        </div>
        {actions}
      </div>
      {children}
    </main>
  );
}

export function Card({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4">
      {title && <h2 className="font-semibold">{title}</h2>}
      {children}
    </section>
  );
}

const TONE = { ok: 'bg-green-100 text-green-800', warn: 'bg-amber-100 text-amber-800', bad: 'bg-red-100 text-red-800', mute: 'bg-slate-100 text-slate-700' };
export function Pill({ tone, children }: { tone: keyof typeof TONE; children: ReactNode }) {
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${TONE[tone]}`}>{children}</span>;
}

export function Note({ tone = 'warn', children }: { tone?: 'warn' | 'bad' | 'info'; children: ReactNode }) {
  const cls = tone === 'bad' ? 'border-red-300 bg-red-50 text-red-900' : tone === 'info' ? 'border-sky-300 bg-sky-50 text-sky-900' : 'border-amber-300 bg-amber-50 text-amber-900';
  return <div className={`rounded-lg border p-3 text-sm ${cls}`}>{children}</div>;
}

export const btn = {
  primary: 'rounded-lg bg-red-700 px-3 py-2 text-sm font-medium text-white disabled:opacity-40',
  plain: 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:opacity-40',
  danger: 'rounded-lg border border-red-300 bg-white px-3 py-2 text-sm text-red-700 disabled:opacity-40',
};
export const input = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm';
