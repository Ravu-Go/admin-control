import { describe, expect, it } from 'vitest';
import { sparkPoints, trendOf } from './TrendCard';

describe('overview trends', () => {
  it('compares with the previous period and never invents a percentage from zero', () => {
    expect(trendOf(1200, 1000)).toEqual({ direction: 'up', delta: 200, ratio: 0.2 });
    expect(trendOf(245, 280)).toMatchObject({ direction: 'down', delta: -35 });
    expect(trendOf(5, 5)).toEqual({ direction: 'flat', delta: 0, ratio: 0 });
    expect(trendOf(3, 0)).toEqual({ direction: 'new', delta: 3, ratio: null });
    expect(trendOf(0, 0)).toEqual({ direction: 'flat', delta: 0, ratio: null });
    expect(trendOf(128, null)).toBeNull();
    expect(trendOf(null, 4)).toBeNull();
  });

  it('scales sparklines to the viewBox and draws flat series level', () => {
    expect(sparkPoints([0, 10])).toBe('0.00,29.00 100.00,3.00');
    expect(sparkPoints([4, 4, 4])).toBe('0.00,16.00 50.00,16.00 100.00,16.00');
    expect(sparkPoints([7])).toBe('0.00,16.00 100.00,16.00');
    expect(sparkPoints([])).toBe('');
  });
});
