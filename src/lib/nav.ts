import { canSeeBom, canViewPlanning, canViewSales, type Me } from './me';

export type NavIcon = 'home' | 'orders' | 'new' | 'inbox' | 'fg' | 'request';
export interface NavItem { href: string; label: string; icon: NavIcon; /** path prefix that marks this item active (default: href) */ match?: string }
export interface NavSection { key: 'home' | 'sale' | 'planning'; title?: string; subtitle?: string; items: NavItem[] }

/** Left-menu sections for this user: each department sees only its own section (admin sees all, read-only). Page guards are unchanged. */
export function buildNav(me: Me | null): NavSection[] {
  const sale: NavItem[] = [];
  if (canViewSales(me)) {
    sale.push({ href: '/sales', label: 'ใบสั่งผลิต', icon: 'orders' });
    if (me!.team) sale.push({ href: '/sales/new', label: 'เปิดใบสั่งผลิตใหม่', icon: 'new' });
  }
  const planning: NavItem[] = [];
  if (canViewPlanning(me)) planning.push({ href: '/planning/inbox', label: 'กล่องงานวางแผน', icon: 'inbox', match: '/planning' });
  if (canSeeBom(me)) {
    planning.push({ href: '/master/fg', label: 'ข้อมูลสินค้า (FG)', icon: 'fg' });
    planning.push({ href: '/master/fg-requests', label: 'คำขอเปิด FG ใหม่', icon: 'request' });
  }
  const sections: NavSection[] = [{ key: 'home', items: [{ href: '/', label: 'หน้าหลัก', icon: 'home' }] }];
  if (sale.length) sections.push({ key: 'sale', title: 'SALE', subtitle: 'ฝ่ายขาย', items: sale });
  if (planning.length) sections.push({ key: 'planning', title: 'PLANNING', subtitle: 'ฝ่ายวางแผน', items: planning });
  return sections;
}

/** href of the item whose path prefix matches longest ('/' only on the home page). */
export function activeHref(items: NavItem[], path: string): string | null {
  let best: NavItem | null = null;
  for (const it of items) {
    const m = it.match ?? it.href;
    const hit = m === '/' ? path === '/' : path === m || path.startsWith(m + '/');
    if (hit && (!best || m.length > (best.match ?? best.href).length)) best = it;
  }
  return best?.href ?? null;
}
