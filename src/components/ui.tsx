import Link from 'next/link';
import type { ReactNode } from 'react';

export function Page({ title, subtitle, back, actions, children, wide }: {
  title: ReactNode; subtitle?: ReactNode; back?: { href: string; label: string }; actions?: ReactNode; children: ReactNode; wide?: boolean;
}) {
  return (
    <main className={`mx-auto flex ${wide ? 'max-w-7xl' : 'max-w-6xl'} flex-col gap-5 px-4 pb-28 pt-5 sm:pb-10`}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          {back && <Link href={back.href} className="mb-1 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-700">‹ {back.label}</Link>}
          <h1 className="text-2xl font-semibold sm:text-[28px]">{title}</h1>
          {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </main>
  );
}

export function Card({ title, step, description, actions, children, className = '' }: {
  title?: ReactNode; step?: number; description?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <section className={`flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)] sm:p-5 ${className}`}>
      {(title || actions) && (
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            {step !== undefined && <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-600 font-display text-sm font-semibold text-white">{step}</span>}
            <div>
              {title && <h2 className="text-lg font-semibold leading-snug">{title}</h2>}
              {description && <p className="text-sm text-slate-500">{description}</p>}
            </div>
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

const TONE = {
  ok: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  warn: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  bad: 'bg-red-50 text-red-700 ring-red-600/20',
  info: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  mute: 'bg-slate-100 text-slate-600 ring-slate-500/15',
};
export function Pill({ tone, children, dot }: { tone: keyof typeof TONE; children: ReactNode; dot?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${TONE[tone]}`}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}{children}
    </span>
  );
}

export function Note({ tone = 'warn', title, children }: { tone?: 'warn' | 'bad' | 'info' | 'ok'; title?: ReactNode; children?: ReactNode }) {
  const cls = {
    bad: 'border-red-200 bg-red-50 text-red-900', info: 'border-sky-200 bg-sky-50 text-sky-900',
    ok: 'border-emerald-200 bg-emerald-50 text-emerald-900', warn: 'border-amber-200 bg-amber-50 text-amber-900',
  }[tone];
  return (
    <div className={`rounded-xl border p-3 text-sm ${cls}`}>
      {title && <p className="font-medium">{title}</p>}
      {children}
    </div>
  );
}

export function Stat({ label, value, tone = 'mute', href, active }: { label: string; value: ReactNode; tone?: keyof typeof TONE; href?: string; active?: boolean }) {
  const dot = { ok: 'bg-emerald-500', warn: 'bg-amber-500', bad: 'bg-red-500', info: 'bg-sky-500', mute: 'bg-slate-400' }[tone];
  const body = (
    <>
      <span className="flex items-center gap-2 text-xs font-medium text-slate-500"><span className={`h-2 w-2 rounded-full ${dot}`} />{label}</span>
      <span className="font-display text-3xl font-semibold tabular-nums">{value}</span>
    </>
  );
  const cls = `flex flex-col gap-1 rounded-2xl border bg-white p-4 transition ${active ? 'border-brand-500 ring-2 ring-brand-100' : 'border-slate-200 hover:border-slate-300'}`;
  return href ? <Link href={href} className={cls}>{body}</Link> : <div className={cls}>{body}</div>;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-1 rounded-2xl border border-dashed border-slate-300 bg-white/60 px-6 py-10 text-center">
      <p className="font-medium text-slate-700">{title}</p>
      {children && <p className="text-sm text-slate-500">{children}</p>}
    </div>
  );
}

export const btn = {
  primary: 'inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-40',
  plain: 'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40',
  ghost: 'inline-flex items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 disabled:opacity-40',
  danger: 'inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm font-medium text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40',
};
export const input = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-[15px] outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-100 disabled:bg-slate-50';
export const label = 'flex flex-col gap-1.5 text-sm font-medium text-slate-700';
