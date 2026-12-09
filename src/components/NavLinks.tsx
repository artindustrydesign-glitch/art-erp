'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { activeHref, type NavIcon as IconName, type NavSection } from '@/lib/nav';

export type { NavItem } from '@/lib/nav';

const ICONS: Record<IconName, string> = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  orders: 'M7 3h8l4 4v14H7zM15 3v4h4M10 12h6M10 16h6',
  new: 'M12 5v14M5 12h14',
  inbox: 'M4 13l2-8h12l2 8M4 13v6h16v-6M4 13h5l1 2h4l1-2h5',
  fg: 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10',
  request: 'M9 5H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-3M9 3h6v4H9zM12 11v6M9 14h6',
};

export function NavIcon({ name, className = 'h-5 w-5' }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={ICONS[name]} />
    </svg>
  );
}

function Menu({ sections, onPick }: { sections: NavSection[]; onPick?: () => void }) {
  const path = usePathname();
  const active = activeHref(sections.flatMap(s => s.items), path);
  return (
    <nav className="flex flex-col gap-5" aria-label="เมนูหลัก">
      {sections.map(s => (
        <div key={s.key}>
          {s.title && (
            <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {s.title} <span className="font-normal normal-case tracking-normal">· {s.subtitle}</span>
            </p>
          )}
          <ul className="flex flex-col gap-0.5">
            {s.items.map(it => {
              const on = it.href === active;
              return (
                <li key={it.href}>
                  <Link href={it.href} onClick={onPick} aria-current={on ? 'page' : undefined}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${on ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100 hover:text-ink'}`}>
                    <NavIcon name={it.icon} className="h-[18px] w-[18px] shrink-0" />{it.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label="ART ERP หน้าหลัก">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/art-logo-sm.png" alt="ART Industry Co., Ltd." className="h-10 w-auto" />
      <span className="border-l border-slate-200 pl-2.5 font-display text-base font-semibold text-slate-700">ERP</span>
    </Link>
  );
}

/** Left menu: fixed on large screens, a slide-in drawer (☰) on phones and tablets. */
export default function Sidebar({ sections, user }: { sections: NavSection[]; user: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [wide, setWide] = useState(true); // lg and up: the menu is always shown
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const sync = () => { setWide(mq.matches); if (mq.matches) setOpen(false); };
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  // lock page scroll behind the open drawer
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open]);

  return (
    <>
      {/* phone / tablet top bar */}
      <header className="no-print sticky top-0 z-30 flex items-center gap-3 border-b border-slate-200 bg-white/95 px-3 py-2 backdrop-blur lg:hidden">
        <button type="button" onClick={() => setOpen(true)} aria-label="เปิดเมนู" aria-expanded={open}
          className="grid h-10 w-10 place-items-center rounded-lg text-slate-700 hover:bg-slate-100">
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden><path d="M4 7h16M4 12h16M4 17h16" /></svg>
        </button>
        <Logo />
      </header>

      {/* drawer */}
      {open && <div className="no-print fixed inset-0 z-40 bg-slate-900/40 lg:hidden" onClick={() => setOpen(false)} aria-hidden />}
      <aside className={`no-print fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:translate-x-0
        ${open ? 'translate-x-0 shadow-xl lg:shadow-none' : '-translate-x-full'}`} aria-label="เมนู" inert={!open && !wide}>
        <div className="flex items-center justify-between px-4 py-4">
          <Logo />
          <button type="button" onClick={() => setOpen(false)} aria-label="ปิดเมนู" className="grid h-9 w-9 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 lg:hidden">✕</button>
        </div>
        <div className="flex-1 overflow-y-auto px-3 pb-4"><Menu sections={sections} onPick={() => setOpen(false)} /></div>
        <div className="border-t border-slate-200 p-4">{user}</div>
      </aside>
    </>
  );
}
