import { expect, it } from 'vitest';
import { fgWeightsText } from '../matchFg';

it('formats weight min/std/max for the FG box', () => {
  expect(fgWeightsText({ weightMin: 17.67, weightStd: 18.22, weightMax: 18.77 })).toBe('นน./ม้วน 17.67 – 18.77 กก. (เฉลี่ย 18.22)');
  expect(fgWeightsText({ weightMin: null, weightStd: null, weightMax: null })).toBe('ยังไม่มีน้ำหนักมาตรฐาน');
});
