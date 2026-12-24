// Module definitions and UI contributions (ARCH §5, ADR-0002). React-free: components are referenced through lazy
// loaders typed as `unknown` here and narrowed by the app layer. Owner specs extend the contribution shapes.
import type { UserTableName } from '../../domain/schemas/export-envelope';
import type { ModuleId } from '../../domain/schemas/settings';
import type { PatientProfile } from '../../domain/schemas/patient-profile';
import type { MealService } from '../meals/meal-service';
import type { ReactionService } from '../reactions/reaction-service';
import type { DomainEvent } from '../events/domain-events';
import type {
  CustomSymptomsRepository,
  DailyHealthRepository,
  DietStageEntriesRepository,
  MealsRepository,
  ReactionsRepository,
} from '../../repositories/types';
import type { ReleaseFlag } from './feature-flags';

export type { ModuleId };

export interface RouteContribution {
  path: string;
  /** Lazy module whose default export is the screen component (React.lazy in app/router.tsx). */
  load: () => Promise<{ default: unknown }>;
  /** Full-screen form route: the bottom nav is hidden. */
  fullScreen?: boolean;
}

export interface NavContribution {
  id: string;
  order: number;
  labelKey: string;
  icon: string;
  path: string;
}

export interface AddSheetTile {
  id: string;
  order: number;
  labelKey: string;
  icon: string;
  /**
   * Opens the tile's flow; the sheet passes the router's navigate (paths carry no entry content). `day` is set when
   * adding to a Journal day (spec 016); the sheet also passes it on in the router's state.
   */
  open(navigate: (path: string) => void, day?: string): void;
  /**
   * Optional live status line rendered inside the tile under its label (spec 006 Check-in "Done ✓"), given `{ day }`; typed as
   * `unknown` here (React-free) and narrowed by the sheet. Renders nothing when there is no status.
   */
  status?: unknown;
}

/**
 * The Quick-add sheet's Repeat row (spec 001 slot, spec 004 B12): a component rendered in the slot (typed `unknown`
 * here, React-free; narrowed by the sheet). It receives `{ onClose }` and renders nothing when there is no candidate.
 */
export interface AddSheetRepeatContribution {
  id: string;
  order: number;
  component: unknown;
}

export interface MoreRowContribution {
  id: string;
  order: number;
  labelKey: string;
  /** Optional second line ("Units, theme, linking window"). */
  metaKey?: string;
  path: string;
  icon?: string;
  /**
   * Optional component that renders the whole row (e.g. a live summary line, spec 002 "Your profile"); typed as
   * `unknown` here (React-free) and narrowed by the More screen. When absent, the row is built from the keys above.
   */
  component?: unknown;
}

export interface ProgressSegmentContribution {
  id: string;
  order: number;
  labelKey: string;
  path: string;
}

export interface TodayContribution {
  id: string;
  order: number;
  /** Today screen slot, e.g. `today-header` or `today-cards`. */
  slot: string;
  /** Component rendered in the slot (typed `unknown` here, React-free; narrowed by the Today screen). */
  component?: unknown;
}

/** An entry in a meal's ⋯ menu contributed by another module (spec 005 "Log symptom after this"). */
export interface MealMenuContribution {
  id: string;
  order: number;
  /** Visible label (from the contributing feature's strings). */
  label: string;
  /** Route to open for the meal (ids only). */
  path(mealId: string): string;
}

/**
 * A section on the meal detail contributed by another module (spec 005 "Symptoms logged after this meal"): a
 * component (typed `unknown` here, React-free; narrowed by the meal detail) that receives `{ mealId }`.
 */
export interface MealDetailContribution {
  id: string;
  order: number;
  component: unknown;
}

export interface CheckInSectionContribution {
  id: string;
  order: number;
  /**
   * The section (spec 006: heading, component and summary), typed as `unknown` here (React-free) and narrowed by the
   * check-in form (`features/daily-health`).
   */
  section?: unknown;
}

/**
 * Content above a Journal day's entries (`/journal/:date`, spec 016), such as its check-in. The component receives
 * `{ date }` (a LocalDate) and is typed as `unknown` here (React-free), narrowed by the Journal screen.
 */
export interface JournalContribution {
  id: string;
  order: number;
  slot: 'journal-day';
  component: unknown;
}

/** What a Journal source may read. */
export interface JournalContext {
  repos: {
    meals: MealsRepository;
    reactions: ReactionsRepository;
    customSymptoms: CustomSymptomsRepository;
    dailyHealth: DailyHealthRepository;
    dietStages: DietStageEntriesRepository;
  };
  clock: { now(): Date; tz(): string };
}

/** The services a Journal row may delete and restore with. */
export interface JournalServices {
  meals: Pick<MealService, 'deleteMeal' | 'restoreMeal'>;
  reactions: Pick<ReactionService, 'delete' | 'restore'>;
}

/** One row of a Journal day. */
export interface JournalEntry {
  id: string;
  /** Instant it is sorted by. */
  at: string;
  /** What the module's own row component shows. */
  data: unknown;
  /** "Lunch deleted." */
  deletedText: string;
}

export interface JournalEntryRowProps {
  entry: JournalEntry;
  onDelete(): void;
}

/** One module's part of the Journal (spec 016). */
export interface JournalSource {
  id: string;
  order: number;
  /** Newest days this module has something on, at most `limit`, newest first. */
  dates(ctx: JournalContext, limit: number): Promise<string[]>;
  /** True when its days aren't entries the person logged (diet stages): the "no entries yet" prompt then stays. */
  background?: boolean;
  /** Parts of the day's line, e.g. "3 meals". */
  counts?(ctx: JournalContext, date: string): Promise<string[]>;
  /** A line of its own with an icon, e.g. "Checked in". */
  mark?(ctx: JournalContext, date: string): Promise<{ icon: string; text: string } | undefined>;
  /** Short text beside the date, e.g. the diet stage. */
  label?(ctx: JournalContext, date: string): Promise<string | undefined>;
  /** Its rows on one day, merged with other modules' rows by time. */
  entries?: {
    load(ctx: JournalContext, date: string): Promise<JournalEntry[]>;
    /** `<li>` component taking `JournalEntryRowProps` (typed `unknown` here, React-free; narrowed by the Journal). */
    Row: unknown;
    remove(services: JournalServices, id: string): Promise<unknown>;
    restore(services: JournalServices, id: string): Promise<unknown>;
  };
}

export type EventHandlerRegistration = {
  [T in DomainEvent['type']]: { type: T; handle(event: Extract<DomainEvent, { type: T }>): void | Promise<void> };
}[DomainEvent['type']];

export interface ModuleDefinition {
  id: ModuleId;
  /** Core modules cannot be disabled. */
  required: boolean;
  /** Build-time gate. */
  releaseFlag?: ReleaseFlag;
  defaultEnabled(profile: PatientProfile | undefined): boolean;
  dependsOn?: ModuleId[];
  routes?: RouteContribution[];
  nav?: NavContribution;
  addSheetTiles?: AddSheetTile[];
  addSheetRepeat?: AddSheetRepeatContribution[];
  moreRows?: MoreRowContribution[];
  progressSegments?: ProgressSegmentContribution[];
  todayContributions?: TodayContribution[];
  mealMenuItems?: MealMenuContribution[];
  mealDetailSections?: MealDetailContribution[];
  checkInSections?: CheckInSectionContribution[];
  journalContributions?: JournalContribution[];
  journalSources?: JournalSource[];
  eventHandlers?: EventHandlerRegistration[];
  /** User tables this module owns (documentation + CSV file list, ARCH §5). */
  exportTables?: UserTableName[];
}

export interface ModuleRegistry {
  all(): ModuleDefinition[];
  isEnabled(id: ModuleId): boolean;
  enabled(): ModuleDefinition[];
  /** Called after the registry re-evaluates (profile or settings changed). Returns an unsubscribe function. */
  subscribe(callback: () => void): () => void;
}
