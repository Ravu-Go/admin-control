import { expect, it } from 'vitest';
import { canonicalPhone } from './AccountDetailsEditor';

it('normalises Tanzanian mobile numbers to the +255 form the API stores', () => {
  expect(canonicalPhone('+255 712 345 678')).toBe('+255712345678');
  expect(canonicalPhone('0612-345-111')).toBe('+255612345111');
  expect(canonicalPhone('712345678')).toBe('+255712345678');
  expect(canonicalPhone('255 712 345 678')).toBe('+255712345678');
  expect(canonicalPhone('0812345678')).toBe('0812345678');
});
