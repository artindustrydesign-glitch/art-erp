import { expect, it } from 'vitest';
import { activeHref, buildNav } from '../nav';
import type { Me, Role } from '../me';

const me = (roles: Role[], team: Me['team'] = null): Me => ({ id: 'u', displayName: 'x', roles: new Set(roles), team, active: true });
const shape = (m: Me | null) => buildNav(m).map(s => [s.key, s.items.map(i => i.href)]);

it('sales staff see only Sale, with new-order link', () => {
  expect(shape(me(['sales_export'], 'export'))).toEqual([['home', ['/']], ['sale', ['/sales', '/sales/new']]]);
});

it('sales manager without a team cannot open orders', () => {
  expect(shape(me(['sales_manager']))).toEqual([['home', ['/']], ['sale', ['/sales']]]);
});

it('planner sees only Planning', () => {
  expect(shape(me(['planner']))).toEqual([['home', ['/']], ['planning', ['/planning/inbox', '/master/fg', '/master/fg-requests']]]);
});

it('bom admin sees FG pages but no inbox', () => {
  expect(shape(me(['bom_admin']))).toEqual([['home', ['/']], ['planning', ['/master/fg', '/master/fg-requests']]]);
});

it('admin sees every page of both sections but no new-order link (view only)', () => {
  expect(shape(me(['admin']))).toEqual([['home', ['/']], ['sale', ['/sales']], ['planning', ['/planning/inbox', '/master/fg', '/master/fg-requests']]]);
});

it('no roles or signed out: home only', () => {
  expect(shape(me([]))).toEqual([['home', ['/']]]);
  expect(shape(null)).toEqual([['home', ['/']]]);
});

it('active link is the longest matching path', () => {
  const hrefs = buildNav(me(['sales_export', 'planner', 'bom_admin'], 'export')).flatMap(s => s.items);
  expect(activeHref(hrefs, '/')).toBe('/');
  expect(activeHref(hrefs, '/sales/new')).toBe('/sales/new');
  expect(activeHref(hrefs, '/sales/abc/print')).toBe('/sales');
  expect(activeHref(hrefs, '/master/fg-requests/1')).toBe('/master/fg-requests');
  expect(activeHref(hrefs, '/master/fg/FG-0001')).toBe('/master/fg');
  expect(activeHref(hrefs, '/planning/wo/1')).toBe('/planning/inbox'); // WO pages belong to the planning inbox
  expect(activeHref(hrefs, '/login')).toBeNull();
});
