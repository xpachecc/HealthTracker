import { describe, expect, it } from 'vitest';
import { localDateOf } from '../dates/local-date';
import { dayCounters } from './day-counters';

const bothOn = { sinceSurgery: true, atHome: true };
const profile = { surgeryDate: '2026-10-12', dischargeDate: '2026-10-17' };

describe('dayCounters', () => {
  it('AC24/AC25: Day 12 since surgery and Day 7 at home on 2026-10-24', () => {
    expect(dayCounters(profile, '2026-10-24', bothOn)).toEqual({ sinceSurgery: 12, atHome: 7 });
  });

  it('surgery day is Day 0 and discharge day is Day 0 at home', () => {
    expect(dayCounters({ surgeryDate: '2026-10-12' }, '2026-10-12', bothOn)).toEqual({ sinceSurgery: 0 });
    expect(dayCounters(profile, '2026-10-17', bothOn)).toEqual({ sinceSurgery: 5, atHome: 0 });
  });

  it('AC25: omits the at-home counter for a discharge date after today', () => {
    expect(dayCounters({ surgeryDate: '2026-10-12', dischargeDate: '2026-10-30' }, '2026-10-24', bothOn)).toEqual({
      sinceSurgery: 12,
    });
  });

  it('omits a surgery counter for a date after today', () => {
    expect(dayCounters({ surgeryDate: '2026-10-25' }, '2026-10-24', bothOn)).toEqual({});
  });

  it('AC26: omits counters for missing dates or a missing profile', () => {
    expect(dayCounters({ dischargeDate: '2026-10-17' }, '2026-10-24', bothOn)).toEqual({ atHome: 7 });
    expect(dayCounters({ surgeryDate: '2026-10-12' }, '2026-10-24', bothOn)).toEqual({ sinceSurgery: 12 });
    expect(dayCounters({}, '2026-10-24', bothOn)).toEqual({});
    expect(dayCounters(undefined, '2026-10-24', bothOn)).toEqual({});
  });

  it('AC28: hides a counter whose preference is off', () => {
    expect(dayCounters(profile, '2026-10-24', { sinceSurgery: false, atHome: true })).toEqual({ atHome: 7 });
    expect(dayCounters(profile, '2026-10-24', { sinceSurgery: true, atHome: false })).toEqual({ sinceSurgery: 12 });
    expect(dayCounters(profile, '2026-10-24', { sinceSurgery: false, atHome: false })).toEqual({});
  });

  it('leap day 2028-02-29 surgery', () => {
    expect(dayCounters({ surgeryDate: '2028-02-29' }, '2028-03-01', bothOn)).toEqual({ sinceSurgery: 1 });
    expect(dayCounters({ surgeryDate: '2028-02-28' }, '2028-02-29', bothOn)).toEqual({ sinceSurgery: 1 });
  });

  it('AC27: DST in America/New_York and Europe/London uses the local calendar day', () => {
    const ny = localDateOf('2026-03-09T04:30:00.000Z', 'America/New_York'); // 00:30 EDT, after spring forward
    expect(dayCounters({ surgeryDate: '2026-03-07', dischargeDate: '2026-03-08' }, ny, bothOn)).toEqual({
      sinceSurgery: 2,
      atHome: 1,
    });
    const london = localDateOf('2026-10-25T23:30:00.000Z', 'Europe/London'); // 23:30 GMT, 25-hour day
    expect(dayCounters({ surgeryDate: '2026-10-24' }, london, bothOn)).toEqual({ sinceSurgery: 1 });
  });

  it('AC27: travel — the same instant in Pacific/Auckland vs America/Los_Angeles uses each zone’s today', () => {
    const instant = '2026-10-24T12:00:00.000Z';
    expect(dayCounters(profile, localDateOf(instant, 'Pacific/Auckland'), bothOn)).toEqual({ sinceSurgery: 13, atHome: 8 });
    expect(dayCounters(profile, localDateOf(instant, 'America/Los_Angeles'), bothOn)).toEqual({ sinceSurgery: 12, atHome: 7 });
  });
});
