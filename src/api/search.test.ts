import { expect, it } from 'vitest';
import { looksLikeName, looksLikePhone } from './search';

it('sends only full mobile numbers and real name words to the member search', () => {
  for (const phone of ['+255 712 345 678', '0712-345-678', '712345678', '255612345678']) expect(looksLikePhone(phone)).toBe(true);
  for (const partial of ['0712345', '0812345678', '+254712345678']) expect(looksLikePhone(partial)).toBe(false);
  for (const name of ['Neema', 'neema mwaka', "O'Brien", 'Zuhura-Ali']) expect(looksLikeName(name)).toBe(true);
  for (const probe of ['Ne', '%%%', 'a_b', 'PAY-123']) expect(looksLikeName(probe)).toBe(false);
});
