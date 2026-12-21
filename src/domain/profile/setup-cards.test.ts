import { describe, expect, it } from 'vitest';
import type { PatientProfile } from '../schemas/patient-profile';
import { SETUP_CARD_IDS, pendingSetupCard, reversalCardId } from './setup-cards';

const today = '2026-10-24';
const member = { id: '3b241101-e2bb-4255-8caf-4136c566a962', name: 'Dr. A. Rivera', role: 'surgeon', phone: '555-0100' };
type Fields = Parameters<typeof pendingSetupCard>[0] & object;

function profile(overrides: Partial<PatientProfile> = {}): Fields {
  return { careTeam: [member], surgeryDate: '2026-10-12', onboardingCompletedAt: '2026-10-20T09:05:00.000Z', ...overrides };
}

describe('pendingSetupCard', () => {
  it('shows nothing without a profile or when nothing is missing', () => {
    expect(pendingSetupCard(undefined, [], today)).toBeUndefined();
    expect(pendingSetupCard(profile(), [], today)).toBeUndefined();
  });

  it('AC37: surgery-date card when the surgery date is missing', () => {
    expect(pendingSetupCard(profile({ surgeryDate: undefined }), [], today)).toBe('setup.surgeryDate');
  });

  it('AC38: care-team card when the care team is empty', () => {
    expect(pendingSetupCard(profile({ careTeam: [] }), [], today)).toBe('setup.careTeam');
  });

  it('AC38: at most one setup card — surgery first, care team after it is dismissed', () => {
    const both = profile({ surgeryDate: undefined, careTeam: [] });
    expect(pendingSetupCard(both, [], today)).toBe(SETUP_CARD_IDS.surgeryDate);
    expect(pendingSetupCard(both, [SETUP_CARD_IDS.surgeryDate], today)).toBe(SETUP_CARD_IDS.careTeam);
    expect(pendingSetupCard(both, [SETUP_CARD_IDS.surgeryDate, SETUP_CARD_IDS.careTeam], today)).toBeUndefined();
  });

  it('setup cards wait until setup is complete', () => {
    expect(pendingSetupCard(profile({ surgeryDate: undefined, careTeam: [], onboardingCompletedAt: undefined }), [], today)).toBeUndefined();
  });

  describe('AC39 planned reversal card', () => {
    const reversal = { ostomy: 'ileostomy', ostomyTemporary: true, plannedReversalDate: '2026-10-20' } as const;

    it('shows once the planned reversal date is reached (on the day and after)', () => {
      expect(pendingSetupCard(profile(reversal), [], today)).toBe('reversal:2026-10-20');
      expect(pendingSetupCard(profile({ ...reversal, plannedReversalDate: today }), [], today)).toBe(`reversal:${today}`);
    });

    it('does not show before the date, for a permanent ostomy, or with no ostomy', () => {
      expect(pendingSetupCard(profile({ ...reversal, plannedReversalDate: '2026-10-25' }), [], today)).toBeUndefined();
      expect(pendingSetupCard(profile({ ...reversal, ostomyTemporary: false }), [], today)).toBeUndefined();
      expect(pendingSetupCard(profile({ ...reversal, ostomyTemporary: undefined }), [], today)).toBeUndefined();
      expect(pendingSetupCard(profile({ ostomy: 'none' }), [], today)).toBeUndefined();
    });

    it('dismissal stores the date, so a changed date shows the card again', () => {
      const dismissed = [reversalCardId('2026-10-20')];
      expect(pendingSetupCard(profile(reversal), dismissed, today)).toBeUndefined();
      expect(pendingSetupCard(profile({ ...reversal, plannedReversalDate: '2026-10-22' }), dismissed, today)).toBe('reversal:2026-10-22');
    });

    it('comes after a pending setup card', () => {
      const p = profile({ ...reversal, careTeam: [] });
      expect(pendingSetupCard(p, [], today)).toBe(SETUP_CARD_IDS.careTeam);
      expect(pendingSetupCard(p, [SETUP_CARD_IDS.careTeam], today)).toBe('reversal:2026-10-20');
    });

    it('works for a colostomy too', () => {
      expect(pendingSetupCard(profile({ ...reversal, ostomy: 'colostomy' }), [], today)).toBe('reversal:2026-10-20');
    });
  });

  it('never mutates the profile or the dismissed list', () => {
    const p = profile({ surgeryDate: undefined });
    const dismissed: string[] = [];
    const before = JSON.stringify(p);
    pendingSetupCard(p, dismissed, today);
    expect(JSON.stringify(p)).toBe(before);
    expect(dismissed).toEqual([]);
  });
});
