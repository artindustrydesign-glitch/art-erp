import { describe, expect, it, vi } from 'vitest';
import { approveOrderWith, submitOrderWith, toRpcError, type WorkflowDeps } from '../workflow';
import { ctx, line, okFg } from './fixtures';

describe('toRpcError', () => {
  it('extracts Thai message from pg error', () => {
    expect(toRpcError({ message: 'ต้องมีอย่างน้อย 1 ลาย' })).toBe('ต้องมีอย่างน้อย 1 ลาย');
    expect(toRpcError({ message: 'ERROR:  ไม่มีสิทธิ์ส่งใบสั่งผลิตนี้\nCONTEXT: PL/pgSQL function' })).toBe('ไม่มีสิทธิ์ส่งใบสั่งผลิตนี้');
    expect(toRpcError(new Error('new row violates row-level security policy'))).toBe('ไม่มีสิทธิ์ทำรายการนี้');
    expect(toRpcError({ message: 'duplicate key value violates unique constraint "production_order_lines_order_id_design_id_key"' })).toBe('มีลายซ้ำในใบสั่งผลิต');
    expect(toRpcError('weird')).toBe('เกิดข้อผิดพลาด ลองใหม่อีกครั้ง');
  });
});

function deps(over: Partial<WorkflowDeps> = {}): WorkflowDeps {
  return {
    loadOrder: vi.fn(async () => ({ fg: okFg, lines: [line(1, 'A020-5', 108)] })),
    loadContext: vi.fn(async () => ctx()),
    rpc: vi.fn(async () => ({ data: null, error: null })),
    ...over,
  };
}

describe('submitOrderWith', () => {
  it('submit refuses when validation fails without calling rpc', async () => {
    const d = deps({ loadOrder: vi.fn(async () => ({ fg: okFg, lines: [line(1, 'C300-1', 5)] })) });
    expect(await submitOrderWith(d, 'o1')).toEqual({ ok: false, error: 'รายการที่ 1: ลายถูกยกเลิก' });
    expect(d.rpc).not.toHaveBeenCalled();
  });

  it('calls sales.submit_order when valid', async () => {
    const d = deps();
    expect(await submitOrderWith(d, 'o1')).toEqual({ ok: true, id: 'o1' });
    expect(d.rpc).toHaveBeenCalledWith('submit_order', { p_order: 'o1' });
  });

  it('maps rpc error to Thai', async () => {
    const d = deps({ rpc: vi.fn(async () => ({ data: null, error: { message: 'ไม่มีสิทธิ์ส่งใบสั่งผลิตนี้' } })) });
    expect(await submitOrderWith(d, 'o1')).toEqual({ ok: false, error: 'ไม่มีสิทธิ์ส่งใบสั่งผลิตนี้' });
  });
});

describe('approveOrderWith', () => {
  it('approveOrder builds snapshot then calls rpc with it', async () => {
    const d = deps({
      loadOrder: vi.fn(async () => ({ fg: okFg, lines: [line(1, 'A020-5', 108), line(2, 'A224-5', 112)] })),
      rpc: vi.fn(async () => ({ data: 'WO-6912-0001', error: null })),
    });
    expect(await approveOrderWith(d, 'o1')).toEqual({ ok: true, id: 'o1', woNo: 'WO-6912-0001' });
    const [fn, args] = (d.rpc as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(fn).toBe('approve_order');
    expect(args.p_order).toBe('o1');
    expect(args.p_snapshot.fgCode).toBe('FG-0050');
    expect(args.p_snapshot.lines).toHaveLength(2);
    expect(args.p_snapshot.coreQty).toBe(220);
  });

  it('approve refuses invalid order without rpc', async () => {
    const d = deps({ loadOrder: vi.fn(async () => ({ fg: { ...okFg, pfThicknessMm: null }, lines: [line(1, 'A020-5', 5)] })) });
    const r = await approveOrderWith(d, 'o1');
    expect(r.ok).toBe(false);
    expect(d.rpc).not.toHaveBeenCalled();
  });
});
