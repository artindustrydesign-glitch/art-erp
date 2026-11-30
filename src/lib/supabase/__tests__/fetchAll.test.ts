import { expect, it } from 'vitest';
import { fetchAll } from '../fetchAll';

it('fetchAll pages until a short page', async () => {
  const calls: [number, number][] = [];
  const sizes = [1000, 1000, 3];
  const rows = await fetchAll<number>((from, to) => {
    calls.push([from, to]);
    const n = sizes[calls.length - 1];
    return Promise.resolve({ data: Array.from({ length: n }, (_, i) => from + i), error: null });
  });
  expect(rows).toHaveLength(2003);
  expect(calls).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
});

it('fetchAll throws Thai error on error', async () => {
  await expect(fetchAll(() => Promise.resolve({ data: null, error: { message: 'boom' } }))).rejects.toThrow('โหลดข้อมูลไม่สำเร็จ: boom');
});
