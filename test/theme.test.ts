import { expect, test } from 'bun:test';
import { toHex } from '../src/ui/theme.ts';

test("computed colors become Monaco's hex", () => {
  expect(toHex('rgb(34, 26, 15)')).toBe('#221a0f');
  expect(toHex('rgba(46, 160, 67, 0.15)')).toBe('#2ea04326');
  expect(toHex('color(srgb 1 0.5 0)')).toBe('#ff8000');
  expect(toHex('color(srgb 1 0.5 0 / 0.4)')).toBe('#ff800066');
});

test('anything else is left to the base theme', () => {
  expect(toHex('')).toBeUndefined();
  expect(toHex('color(display-p3 1 0 0)')).toBeUndefined();
});
