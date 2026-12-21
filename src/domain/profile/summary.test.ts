import { describe, expect, it } from 'vitest';
import { profileSummary } from './summary';

describe('profileSummary', () => {
  it('full profile: procedure short, surgery date, ostomy', () => {
    expect(profileSummary({ procedureType: 'lar', surgeryDate: '2026-10-12', ostomy: 'none' })).toEqual([
      { kind: 'procedure', shortKey: 'procedure.lar.short' },
      { kind: 'surgery', date: '2026-10-12' },
      { kind: 'ostomy', ostomy: 'none', temporary: false },
    ]);
  });

  it('marks a temporary colostomy or ileostomy', () => {
    expect(profileSummary({ ostomy: 'ileostomy', ostomyTemporary: true })).toEqual([
      { kind: 'ostomy', ostomy: 'ileostomy', temporary: true },
    ]);
    expect(profileSummary({ ostomy: 'colostomy', ostomyTemporary: false })).toEqual([
      { kind: 'ostomy', ostomy: 'colostomy', temporary: false },
    ]);
    expect(profileSummary({ ostomy: 'colostomy' })).toEqual([{ kind: 'ostomy', ostomy: 'colostomy', temporary: false }]);
  });

  it('omits unknown parts', () => {
    expect(profileSummary({ surgeryDate: '2026-10-12' })).toEqual([{ kind: 'surgery', date: '2026-10-12' }]);
    expect(profileSummary({ procedureType: 'whipple', ostomy: 'none' })).toEqual([
      { kind: 'procedure', shortKey: 'procedure.whipple.short' },
      { kind: 'ostomy', ostomy: 'none', temporary: false },
    ]);
    expect(profileSummary({})).toEqual([]);
    expect(profileSummary(undefined)).toEqual([]);
  });

  it('uses the Other short key for a custom procedure', () => {
    expect(profileSummary({ procedureType: 'other' })).toEqual([{ kind: 'procedure', shortKey: 'procedure.other.short' }]);
  });
});
