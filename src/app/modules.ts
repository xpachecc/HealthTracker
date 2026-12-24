// v1 module definitions (spec 001 §Behavior). Contributions are added by the owning features/specs.
import { bowelDefaultEnabled, ostomyDefaultEnabled } from '../application/modules/ostomy-bowel-defaults';
import type { ModuleDefinition } from '../application/modules/types';
import { alertJournalContributions, alertRoutes, alertTodayContributions, AlertsTodayCard } from '../features/alerts';
import { dietStageJournalContributions, dietStageJournalSources, dietStageRoutes, MoreStageGuideRow, StageBadgeContainer } from '../features/diet-stages';
import { foodRoutes } from '../features/foods';
import {
  mealAddSheetRepeat,
  mealAddSheetTiles,
  mealExportTables,
  mealJournalSources,
  mealRoutes,
  mealTodayContributions,
} from '../features/meals';
import { dataTransferMoreRows, dataTransferRoutes, dataTransferTodayContributions } from '../features/data-transfer';
import { onboardingRoutes } from '../features/onboarding';
import { ostomyCheckInSections } from '../features/ostomy';
import {
  reactionAddSheetTiles,
  reactionExportTables,
  reactionJournalContributions,
  reactionJournalSources,
  reactionMealDetailSections,
  reactionMealMenuItems,
  reactionRoutes,
  reactionTodayContributions,
} from '../features/reactions';
import {
  bowelCheckInSections,
  dailyHealthAddSheetTiles,
  dailyHealthCheckInSections,
  dailyHealthJournalContributions,
  dailyHealthJournalSources,
  dailyHealthRoutes,
  dailyHealthTodayContributions,
} from '../features/daily-health';
import { DayCounters, MoreCareTeamRow, MoreProfileRow, profileRoutes, TodayProfileCards } from '../features/profile';
import { symptomsMoreRows, symptomsRoutes } from '../features/settings';

const always = () => true;
const never = () => false;

export const moduleDefinitions: ModuleDefinition[] = [
  {
    id: 'core',
    required: true,
    defaultEnabled: always,
    // First-run flow and profile editing (spec 002): /welcome, /setup/*, /more/profile.
    // Notes & prompts inbox and detail (spec 004 D8; shared with 005).
    // Spec 007: /more/data (export, restore, undo, delete all).
    routes: [...onboardingRoutes, ...profileRoutes, ...alertRoutes, ...dataTransferRoutes],
    moreRows: [
      { id: 'profile', order: 10, labelKey: 'more.profile', path: '/more/profile', component: MoreProfileRow },
      { id: 'care-team', order: 20, labelKey: 'more.careTeam', path: '/more/care-team', component: MoreCareTeamRow },
      {
        id: 'preferences',
        order: 60,
        labelKey: 'more.preferences',
        metaKey: 'more.preferences.meta',
        path: '/more/preferences',
      },
      ...dataTransferMoreRows,
      { id: 'about', order: 90, labelKey: 'more.about', path: '/more/about' },
    ],
    // Spec 002: day counters in the Today header and one gentle profile card.
    todayContributions: [
      { id: 'day-counters', order: 25, slot: 'today-header', component: DayCounters },
      { id: 'profile-cards', order: 10, slot: 'today-cards', component: TodayProfileCards },
      // Spec 004 D8: a link to the unread notes while unread notes exist.
      { id: 'alerts-card', order: 30, slot: 'today-entries', component: AlertsTodayCard },
      // Spec 005: the red-flag care notice, first among the cards while a red flag is unread.
      ...alertTodayContributions,
      // Spec 007: "Restored. …" after a restore.
      ...dataTransferTodayContributions,
    ],
    // Spec 006 D6: the red-flag notice also on a Journal day (minimal Journal contribution, accepted default).
    journalContributions: alertJournalContributions,
  },
  {
    id: 'diet',
    required: true,
    defaultEnabled: always,
    // Spec 003: stage guide, Stage screen, change flow, entry edit (routes added by the task that builds each screen).
    routes: dietStageRoutes,
    journalContributions: dietStageJournalContributions,
    journalSources: dietStageJournalSources,
    moreRows: [
      { id: 'stage-guide', order: 30, labelKey: 'more.stageGuide', path: '/more/stages', component: MoreStageGuideRow },
    ],
    todayContributions: [{ id: 'stage-badge', order: 20, slot: 'today-header', component: StageBadgeContainer }],
    progressSegments: [{ id: 'stage', order: 1, labelKey: 'progress.stage', path: '/progress/stage' }],
  },
  {
    id: 'meals',
    required: true,
    defaultEnabled: always,
    // Spec 004: meal/drink form, detail and edit, Quick-add Meal/Drink tiles and Repeat row, Today tiles and rows.
    routes: [...mealRoutes, ...foodRoutes],
    addSheetTiles: mealAddSheetTiles,
    addSheetRepeat: mealAddSheetRepeat,
    exportTables: mealExportTables,
    journalSources: mealJournalSources,
    todayContributions: mealTodayContributions,
    progressSegments: [{ id: 'foods', order: 2, labelKey: 'progress.foods', path: '/progress/foods' }],
  },
  {
    id: 'reactions',
    required: true,
    defaultEnabled: always,
    // Spec 005: reaction form and edit, Quick-add Symptom tile, Today rows and "Symptom saved.", meal ⋯ menu item and
    // meal detail section.
    routes: [...reactionRoutes, ...symptomsRoutes],
    moreRows: symptomsMoreRows,
    addSheetTiles: reactionAddSheetTiles,
    exportTables: reactionExportTables,
    journalContributions: reactionJournalContributions,
    journalSources: reactionJournalSources,
    todayContributions: reactionTodayContributions,
    mealMenuItems: reactionMealMenuItems,
    mealDetailSections: reactionMealDetailSections,
  },
  {
    id: 'daily-health',
    required: true,
    defaultEnabled: always,
    // Spec 006: the check-in route and its core sections (Feelings, Sleep, Body, Fluids, Notes).
    routes: dailyHealthRoutes,
    checkInSections: dailyHealthCheckInSections,
    // Spec 006 AC6: Today check-in card and the Quick-add Check-in tile.
    todayContributions: dailyHealthTodayContributions,
    addSheetTiles: dailyHealthAddSheetTiles,
    journalContributions: dailyHealthJournalContributions,
    journalSources: dailyHealthJournalSources,
  },
  // Spec 002 AC30: ostomy on with a colostomy/ileostomy; bowel otherwise (incl. no answer). Overrides win.
  { id: 'ostomy', required: false, defaultEnabled: ostomyDefaultEnabled, checkInSections: ostomyCheckInSections },
  { id: 'bowel', required: false, defaultEnabled: bowelDefaultEnabled, checkInSections: bowelCheckInSections },
  // Unreleased modules: release flags default off (.env).
  { id: 'exercise', required: false, releaseFlag: 'VITE_FLAG_EXERCISE', defaultEnabled: always },
  { id: 'goals', required: false, releaseFlag: 'VITE_FLAG_GOALS', defaultEnabled: always },
  { id: 'reports', required: false, releaseFlag: 'VITE_FLAG_REPORTS', defaultEnabled: always },
  // Runtime switch is settings.ai.enabled (ARCH §5), wired by spec 011.
  { id: 'ai-notes', required: false, releaseFlag: 'VITE_FLAG_AI_NOTES', defaultEnabled: never },
];
