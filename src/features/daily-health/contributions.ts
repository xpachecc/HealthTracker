// `daily-health` module contributions (spec 006 §Technical Design; assembled in app/modules.ts). Check-in sections in
// order: Feelings (10) · Sleep (20) · Bowel (30, `bowel` module) · Ostomy (40, `ostomy` module) · Body (50) · Fluids
// (60) · Notes (70). Disabling a module hides its section only; data stays and is exported.
import type {
  AddSheetTile,
  CheckInSectionContribution,
  JournalContribution,
  JournalSource,
  TodayContribution,
} from '../../application/modules/types';
import { CheckInJournalAddEntry, CheckInJournalMarker } from './components/CheckInJournalMarker';
import { CheckInTileStatus, TodayCheckInCard } from './components/TodayCheckInCard';
import { CHECKIN_TODAY_ROUTE } from './routes';
import { dailyHealthStrings as s } from './strings';
import { feelingsSection } from './components/FeelingsSection';
import { bodySection } from './sections/BodySection';
import { bowelSection } from './sections/bowel/BowelSection';
import { fluidsSection } from './sections/FluidsSection';
import { notesSection } from './sections/NotesSection';
import { sleepSection } from './sections/sleep/SleepSection';

export const dailyHealthCheckInSections: CheckInSectionContribution[] = [
  { id: 'feelings', order: 10, section: feelingsSection },
  { id: 'sleep', order: 20, section: sleepSection },
  { id: 'body', order: 50, section: bodySection },
  { id: 'fluids', order: 60, section: fluidsSection },
  { id: 'notes', order: 70, section: notesSection },
];

/** Contributed by the `bowel` module (default when `profile.ostomy` is `none` or not answered, AC10). */
export const bowelCheckInSections: CheckInSectionContribution[] = [{ id: 'bowel', order: 30, section: bowelSection }];

/** Today: the check-in card (AC1, AC6), after the meal tiles. */
export const dailyHealthTodayContributions: TodayContribution[] = [
  { id: 'checkin-card', order: 5, slot: 'today-cards', component: TodayCheckInCard },
];

/** Quick-add "Check-in" tile (UX §6.3): opens today's check-in; shows "Done ✓" once it exists (AC6). */
export const dailyHealthAddSheetTiles: AddSheetTile[] = [
  {
    id: 'checkin',
    order: 4,
    labelKey: 'quickAdd.checkIn',
    icon: 'sun',
    status: CheckInTileStatus,
    // `/log/checkin` (no date) resolves to today's check-in in the device zone, so the tile needs no clock.
    open: (navigate) => navigate(CHECKIN_TODAY_ROUTE),
  },
];

/** Journal days (spec 016): "Checked in" only on days that have a check-in. */
export const dailyHealthJournalSources: JournalSource[] = [
  {
    id: 'check-ins',
    order: 30,
    dates: ({ repos }, limit) => repos.dailyHealth.newestLocalDates(limit),
    mark: async ({ repos }, date) =>
      (await repos.dailyHealth.getByLocalDate(date)) === undefined ? undefined : { icon: 'sun', text: s.today.checkedIn },
  },
];

/** Journal day (AC30, AC33): check-in marker and the "Check-in" entry under "Add entry for this day". */
export const dailyHealthJournalContributions: JournalContribution[] = [
  { id: 'checkin-marker', order: 10, slot: 'journal-day', component: CheckInJournalMarker },
  { id: 'checkin-add', order: 10, slot: 'journal-add', component: CheckInJournalAddEntry },
];
