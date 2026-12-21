// Today profile cards (spec 002 AC37–AC39). Computed on render from profile + today; never mutates data.
import type { LocalDateString } from '../schemas/common';
import type { PatientProfile } from '../schemas/patient-profile';

export const SETUP_CARD_IDS = { surgeryDate: 'setup.surgeryDate', careTeam: 'setup.careTeam' } as const;
export type ReversalCardId = `reversal:${string}`;
export type ProfileCardId = (typeof SETUP_CARD_IDS)[keyof typeof SETUP_CARD_IDS] | ReversalCardId;

export function reversalCardId(plannedReversalDate: LocalDateString): ReversalCardId {
  return `reversal:${plannedReversalDate}`;
}

type CardFields = Pick<
  PatientProfile,
  'surgeryDate' | 'careTeam' | 'ostomy' | 'ostomyTemporary' | 'plannedReversalDate' | 'onboardingCompletedAt'
>;

/**
 * The one card to show, or `undefined`. Order: surgery-date card, then care-team card (both only after setup is
 * complete — AC37/AC38), then the planned-reversal card (AC39: `ostomy ≠ 'none'`, `ostomyTemporary === true`,
 * `plannedReversalDate ≤ today`). A card id in `dismissed` never shows again; the reversal id embeds the date, so a
 * changed date shows the card again.
 */
export function pendingSetupCard(
  profile: CardFields | undefined,
  dismissed: readonly string[],
  today: LocalDateString,
): ProfileCardId | undefined {
  if (profile === undefined) return undefined;
  const open = (id: ProfileCardId) => !dismissed.includes(id);
  if (profile.onboardingCompletedAt !== undefined) {
    if (profile.surgeryDate === undefined && open(SETUP_CARD_IDS.surgeryDate)) return SETUP_CARD_IDS.surgeryDate;
    if (profile.careTeam.length === 0 && open(SETUP_CARD_IDS.careTeam)) return SETUP_CARD_IDS.careTeam;
  }
  const { ostomy, ostomyTemporary, plannedReversalDate } = profile;
  if (ostomy !== 'none' && ostomyTemporary === true && plannedReversalDate !== undefined && plannedReversalDate <= today) {
    const id = reversalCardId(plannedReversalDate);
    if (open(id)) return id;
  }
  return undefined;
}
