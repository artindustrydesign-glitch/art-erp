import { describe, expect, it } from 'vitest';
import { validateOrder } from '../validate';
import { STATUS_LABEL } from '../status';
import { ctx, line, okFg } from './fixtures';

describe('validateOrder', () => {
  it('valid order passes with total rolls', () => {
    const r = validateOrder(okFg, [line(1, 'A020-5', 108), line(2, 'A224-5', 112)], ctx());
    expect(r).toMatchObject({ ok: true, orderErrors: [], totalRolls: 220 });
  });

  it('duplicate design blocked', () => {
    const r = validateOrder(okFg, [line(1, 'A020-5', 10), line(2, ' a020-5 ', 5)], ctx());
    expect(r.ok).toBe(false);
    expect(r.lines[1].errors).toContain('ลายซ้ำกับรายการที่ 1');
    expect(r.lines[0].errors).toEqual([]);
  });

  it('rolls must be positive integer', () => {
    for (const n of [0, -1, 2.5, Number.NaN]) {
      const r = validateOrder(okFg, [line(1, 'A020-5', n)], ctx());
      expect(r.lines[0].errors).toContain('จำนวนม้วนต้องเป็นจำนวนเต็มมากกว่า 0');
    }
  });

  it('design warnings do not block', () => {
    const r = validateOrder(okFg, [line(1, 'B100-1', 5), line(2, 'B200-1', 5)], ctx());
    expect(r.ok).toBe(true);
    expect(r.lines[0].warnings).toEqual(['สถานะลาย: มีตำหนิ รอส่งซ่อม']);
    expect(r.lines[1].warnings).toEqual(['สถานะลาย: ไม่ระบุ']);
  });

  it('cancelled design blocks', () => {
    const r = validateOrder(okFg, [line(1, 'C300-1', 5)], ctx());
    expect(r.lines[0].errors).toEqual(['ลายถูกยกเลิก']);
    expect(r.lines[0].warnings).toEqual([]);
  });

  it('unknown design blocks', () => {
    expect(validateOrder(okFg, [line(1, 'ZZZ', 5)], ctx()).lines[0].errors).toEqual(['ไม่พบ ID หรือสี']);
  });

  it('FG not ok blocks whole order', () => {
    const r = validateOrder({ ...okFg, pfThicknessMm: null }, [line(1, 'A020-5', 5)], ctx());
    expect(r.ok).toBe(false);
    expect(r.orderErrors).toEqual(['FG ยังคำนวณ BOM ไม่ได้: รอกรอกความหนาพื้นพิมพ์/ใส']);
  });

  it('no lines', () => {
    expect(validateOrder(okFg, [], ctx()).orderErrors).toEqual(['ต้องมีอย่างน้อย 1 ลาย']);
  });

  it('status labels are exact', () => {
    expect(STATUS_LABEL).toEqual({ draft: 'ร่าง', awaiting_due: 'รอวางแผนยืนยันวัน', awaiting_approval: 'รออนุมัติ', released: 'ส่งวางแผนแล้ว', cancelled: 'ยกเลิก' });
  });
});
