import { describe, expect, it } from 'vitest';
import { addDays, mergeDays } from './day-list';

const TODAY = '2026-10-24';
const back = (n: number) => addDays(TODAY, -n);

describe('mergeDays (spec 016 AC-1 to AC-3)', () => {
  it('lists each day once, newest first, with today first even without entries', () => {
    expect(mergeDays([['2026-10-23', '2026-10-20'], ['2026-10-23', '2026-10-21']], TODAY, 30)).toEqual({
      dates: [TODAY, '2026-10-23', '2026-10-21', '2026-10-20'],
      more: false,
    });
    expect(mergeDays([], TODAY, 30)).toEqual({ dates: [TODAY], more: false });
  });

  it('stops at the limit and says whether older days are left', () => {
    const days = Array.from({ length: 31 }, (_, i) => back(i));
    expect(mergeDays([days], TODAY, 30)).toEqual({ dates: days.slice(0, 30), more: true });
    expect(mergeDays([days.slice(0, 30)], TODAY, 30).more).toBe(false);
  });

  it('keeps a day after today (an entry logged before travelling west), below today', () => {
    expect(mergeDays([['2026-10-25', '2026-10-23']], TODAY, 30).dates).toEqual([TODAY, '2026-10-25', '2026-10-23']);
  });
});

describe('addDays', () => {
  it('crosses months, years and leap days', () => {
    expect(addDays('2026-10-01', -1)).toBe('2026-09-30');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });
});
