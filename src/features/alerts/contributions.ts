// Alerts contributions (spec 005 AC27, AC29): the red-flag care notice at the top of Today (first card).
import type { JournalContribution, TodayContribution } from '../../application/modules/types';
import { TodayCareNotice } from './components/TodayCareNotice';

export const alertTodayContributions: TodayContribution[] = [
  { id: 'care-notice', order: 0, slot: 'today-cards', component: TodayCareNotice },
];

/** The same notice on a Journal day, so a check-in finished from there shows it on return (spec 006 AC22, D6). */
export const alertJournalContributions: JournalContribution[] = [
  { id: 'care-notice', order: 0, slot: 'journal-day', component: TodayCareNotice },
];
