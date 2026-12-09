import { describe, expect, it } from 'vitest';
import { assignProposals, buildOutputs, type Row } from '../build';
import type { Ref, Spec } from '../match';

const spec = (code: string, type: Spec['type'], name: string, width: number, thickness: number): Spec =>
  ({ code, type, name, width, thickness, backPrint: '', emboss: '' });
const ref: Ref = {
  specs: [spec('SB-101', 'BK', 'พื้นหลังเสื่อ EM008-84x1.5x250YGEM', 84, 1.5), spec('SP-019', 'PF', 'พื้นพิมพ์ 77 in x 0.04 mm x 2000 Y', 77, 0.04),
    spec('SC-018', 'CL', 'ใสทับหน้า76inx0.008mmx8000Y', 76, 0.008)],
  colors: [{ code: 'C01', name: 'สีขาว' }, { code: 'C30', name: 'เหลืองมะนาวTL' }],
  designs: new Set(['A020-5']),
};
const row = (p: Partial<Row>): Row => ({
  cat: 'clear', oldCode: 'X', name: 'x', balance: 0, lastMove: '2026-12-01', parsed: { width: 76, thickness: 0.008 },
  match: { code: 'SC-018', status: 'ตรง', reason: '', candidates: [] }, ...p,
});

describe('assignProposals', () => {
  it('numbers each distinct new spec and colour once, after the highest existing number', () => {
    const newSb = { kind: 'SB' as const, key: '84x0.5|EM001', label: '84"×0.5มม. EM001' };
    const newC = { kind: 'C' as const, key: 'บลอนด์', label: 'บลอนด์' };
    const rows = assignProposals([
      row({ cat: 'backing', match: { code: null, status: 'เสนอใหม่', reason: '', candidates: [], spec: newSb } }),
      row({ cat: 'backing', oldCode: 'Y', match: { code: null, status: 'เสนอใหม่', reason: '', candidates: [], spec: { ...newSb } } }),
      row({ cat: 'pfcolor', match: { code: null, status: 'เสนอใหม่', reason: '', candidates: [], spec: 'SP-019', suffix: newC } }),
    ], ref);
    expect(rows.map(r => r.match.code)).toEqual(['SB-102', 'SB-102', 'SP-019/C31']);
    expect(rows.every(r => r.match.status === 'เสนอใหม่')).toBe(true);
  });
});

describe('buildOutputs', () => {
  it('merges old codes that map to one new code, sums yards, keeps both old codes in the note', () => {
    const out = buildOutputs([row({ oldCode: 'PT760008TC', balance: 100 }), row({ oldCode: 'PT760008TC2', balance: 50 })], ref, '2026-12-09', { clear: '2026-12-08' });
    expect(out.items.clear).toHaveLength(1);
    expect(out.items.clear[0]).toMatchObject({ code: 'SC-018', category: 'ใสทับหน้า', unit: 'หลา', active: 'TRUE', note: 'รหัสเดิม: PT760008TC, PT760008TC2' });
    expect(out.opening).toEqual([expect.objectContaining({ code: 'SC-018', qty: 150, type: 'ยกมา', docNo: 'ยกมา-2026-12-09', date: '2026-12-09' })]);
  });
  it('rows to review stay out of items and opening but are in the map, and totals still balance', () => {
    const out = buildOutputs([row({ balance: 100 }), row({ oldCode: 'R', balance: 30, match: { code: null, status: 'ต้องตรวจ', reason: 'x', candidates: ['SC-007', 'SC-019'] } })],
      ref, '2026-12-09', { clear: '2026-12-08' });
    expect(out.items.clear.map(i => i.code)).toEqual(['SC-018']);
    expect(out.map.find(m => m.oldCode === 'R')).toMatchObject({ newCode: '', status: 'ต้องตรวจ', candidates: 'SC-007, SC-019', balance: 30 });
    expect(out.totals.clear).toEqual({ before: 130, after: 100, review: 30 });
  });
  it('zero balance with no movement for over 90 days is inactive and gets no opening line', () => {
    const out = buildOutputs([row({ balance: 0, lastMove: '2026-08-01' })], ref, '2026-12-09', { clear: '2026-12-08' });
    expect(out.items.clear[0].active).toBe('FALSE');
    expect(out.opening).toEqual([]);
  });
});
