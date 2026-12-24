// `reactions` module contributions (spec 005 §Technical Design; assembled in app/modules.ts).
import type {
  AddSheetTile,
  JournalContribution,
  JournalSource,
  MealDetailContribution,
  MealMenuContribution,
  TodayContribution,
} from '../../application/modules/types';
import type { UserTableName } from '../../domain/schemas/export-envelope';
import { MealSymptomsSection } from './components/MealSymptomsSection';
import { JournalReactionRow } from './components/ReactionTimelineRow';
import { loadReactionDay } from './components/reaction-day';
import { ReactionsTimeline } from './components/ReactionsTimeline';
import { SymptomSavedSnackbar } from './components/SymptomSavedSnackbar';
import { groupEntries } from './components/reaction-entry';
import { reactionStrings as s } from './strings';

export const reactionAddSheetTiles: AddSheetTile[] = [
  {
    id: 'symptom',
    order: 3,
    labelKey: 'quickAdd.symptom',
    icon: 'symptom',
    open: (navigate) => navigate('/log/reaction/new'),
  },
];

export const reactionTodayContributions: TodayContribution[] = [
  { id: 'symptom-saved', order: 90, slot: 'today-cards', component: SymptomSavedSnackbar },
  { id: 'reaction-timeline', order: 20, slot: 'today-timeline', component: ReactionsTimeline },
];

/** "Symptom saved." on the Journal day a symptom was logged from (spec 016 FR-10). */
export const reactionJournalContributions: JournalContribution[] = [
  { id: 'symptom-saved', order: 90, slot: 'journal-day', component: SymptomSavedSnackbar },
];

/** Meal ⋯ menu "Log symptom after this" (AC8). */
export const reactionMealMenuItems: MealMenuContribution[] = [
  { id: 'log-symptom', order: 10, label: s.entry.logAfterMeal, path: (mealId) => `/log/reaction/new?meal=${mealId}` },
];

/** Meal detail "Symptoms logged after this meal". */
export const reactionMealDetailSections: MealDetailContribution[] = [
  { id: 'meal-symptoms', order: 10, component: MealSymptomsSection },
];

/** Journal days (spec 016): symptoms saved together count once, as on Today. */
export const reactionJournalSources: JournalSource[] = [
  {
    id: 'symptoms',
    order: 20,
    dates: ({ repos }, limit) => repos.reactions.newestLocalDates(limit),
    counts: async ({ repos }, date) => {
      const entries = groupEntries(await repos.reactions.listByLocalDate(date)).length;
      return entries > 0 ? [s.entry.journalCount(entries)] : [];
    },
    entries: {
      load: async ({ repos }, date) =>
        (await loadReactionDay(repos, date)).flatMap((day) => {
          const first = day.members[0];
          return first === undefined
            ? []
            : [{ id: first.id, at: first.observedAt, data: day, deletedText: s.entry.deleted }];
        }),
      Row: JournalReactionRow,
      remove: ({ reactions }, id) => reactions.delete(id),
      restore: ({ reactions }, id) => reactions.restore(id),
    },
  },
];

export const reactionExportTables: UserTableName[] = ['reactions', 'customSymptoms'];
