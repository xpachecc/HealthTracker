import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { useServices } from '../../../app/providers';
import { pendingSetupCard, SETUP_CARD_IDS } from '../../../domain/profile/setup-cards';
import { useToday } from '../../_shared';
import { useProfile } from '../hooks/useProfile';
import { profileStrings } from '../strings';
import { formatMonthDay } from './format';
import type { ProfileLocationState } from './ProfileForm';
import { actionsClass, buttonClass, noteClass } from '../../../ui/classes';

const s = profileStrings.cards;

/** At most one gentle profile card on Today (AC37–AC39); computed on render, never changes the profile. */
export function TodayProfileCards() {
  const { repos, services } = useServices();
  const navigate = useNavigate();
  const profile = useProfile();
  const today = useToday();
  const dismissed = useLiveQuery(async () => (await repos.meta.get('ui.dismissedCards')) ?? [], [repos.meta]);
  if (profile === undefined || dismissed === undefined) return null;

  const card = pendingSetupCard(profile ?? undefined, dismissed, today);
  if (card === undefined) return null;

  let message: string;
  let actionLabel: string = s.add;
  let open: () => void;
  if (card === SETUP_CARD_IDS.surgeryDate) {
    message = s.surgeryDate;
    const state: ProfileLocationState = { focus: 'surgeryDate' };
    open = () => navigate('/more/profile', { state });
  } else if (card === SETUP_CARD_IDS.careTeam) {
    message = s.careTeam;
    open = () => navigate('/more/care-team');
  } else {
    message = s.reversal(formatMonthDay(card.slice('reversal:'.length)));
    actionLabel = s.update;
    open = () => navigate('/more/profile');
  }

  return (
    <div className={`${noteClass} flex flex-col gap-2`}>
      <p>{message}</p>
      <div className={actionsClass}>
        <button type="button" className={buttonClass('secondary')} onClick={open}>
          {actionLabel}
        </button>
        <button type="button" className={buttonClass('text')} onClick={() => void services.profile.dismissCard(card)}>
          {s.dismiss}
        </button>
      </div>
    </div>
  );
}
