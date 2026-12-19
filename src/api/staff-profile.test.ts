import { describe, expect, it } from 'vitest';
import { normalisePhone } from './staff-profile';

describe('normalisePhone', () => {
  it('accepts the forms staff type for Tanzanian mobile numbers', () => {
    expect(normalisePhone('+255712345678')).toBe('+255712345678');
    expect(normalisePhone('+255 712 345 678')).toBe('+255712345678');
    expect(normalisePhone('0712 345 678')).toBe('+255712345678');
    expect(normalisePhone('255612345678')).toBe('+255612345678');
    expect(normalisePhone('(0712) 345-678')).toBe('+255712345678');
  });
  it('refuses numbers the API would reject', () => {
    for (const value of ['', '12345', '+255512345678', '0812345678', '+2557123456789', '+254712345678', '07123456a8']) expect(normalisePhone(value)).toBeNull();
  });
});
