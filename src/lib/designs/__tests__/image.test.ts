import { expect, it } from 'vitest';
import { designImageUrl } from '../image';

it('no file id gives no url', () => {
  expect(designImageUrl(null)).toBeNull();
  expect(designImageUrl(undefined)).toBeNull();
  expect(designImageUrl('  ')).toBeNull();
});

it('builds Drive thumbnail url, default width 400', () => {
  expect(designImageUrl('abc')).toBe('https://drive.google.com/thumbnail?id=abc&sz=w400');
  expect(designImageUrl(' abc ', 1600)).toBe('https://drive.google.com/thumbnail?id=abc&sz=w1600');
});

it('encodes odd characters', () => {
  expect(designImageUrl('a&b')).toBe('https://drive.google.com/thumbnail?id=a%26b&sz=w400');
});
