// ProfileService (spec 002 §Technical Design): every PatientProfile write goes through here — validate (Zod via the
// repository + clock-dependent checks) → one transaction (profile, meta, changes) → emit `profile.updated` (no payload)
// after commit.
import { localDateOf } from '../../domain/dates/local-date';
import { PROFILE_DATE_ISSUES, validateProfileAgainstToday, type ProfileDateIssue } from '../../domain/profile/validate';
import {
  PATIENT_PROFILE_ID,
  PROFILE_LIMITS,
  normalizeProfileFields,
  type CareTeamMember,
  type CareTeamMemberInput,
  type PatientProfile,
  type PatientProfileInput,
} from '../../domain/schemas/patient-profile';
import {
  EntityNotFoundError,
  type EntityInput,
  type MetadataKey,
  type MetaStore,
  type OnboardingStep,
  type ProfileRepository,
  type UnitOfWork,
} from '../../repositories/types';
import type { DomainEvent } from '../events/domain-events';
import type { EventBus } from '../events/event-bus';
import { hasOstomy } from '../modules/ostomy-bowel-defaults';
import type { Clock } from '../ports/clock';
import type { IdGenerator } from '../ports/ids';
import type { SettingsStore } from './settings-service';

/** Setup steps in order; the index is what `meta.onboardingStep` records (spec 002 AC20). */
export const SETUP_STEP_INDEX = { surgery: 1, ostomy: 2, stage: 3, constraints: 4, careTeam: 5 } as const satisfies Record<
  string,
  OnboardingStep
>;
export type SetupStep = keyof typeof SETUP_STEP_INDEX;

/** Editable profile fields (no id, metadata or onboarding bookkeeping). `undefined` clears a field. */
export type ProfilePatch = Partial<Omit<PatientProfileInput, 'id' | MetadataKey | 'onboardingCompletedAt'>>;

export type LandingRoute = '/today' | '/setup/surgery';

/** Clock-dependent validation failed (AC5, AC6, AC10); nothing was written. Carries codes only, never values. */
export class ProfileValidationError extends Error {
  override readonly name = 'ProfileValidationError';
  constructor(readonly issues: ProfileDateIssue[]) {
    super('Profile validation failed');
  }
}

/** A care-team member as entered in the form; the service assigns the `id`. */
export type CareTeamMemberFields = Omit<CareTeamMemberInput, 'id'>;

/** The care team already has the maximum of 20 people (AC15); nothing was written. */
export class CareTeamFullError extends Error {
  override readonly name = 'CareTeamFullError';
  constructor() {
    super('The care team already has the maximum number of people');
  }
}

/** Which "Check-ins will now ask about …" message the profile screen shows after an ostomy change (AC32). */
export type CheckInsNowAskAbout = 'ostomy' | 'bowel';

export interface ProfileUpdateResult {
  profile: PatientProfile;
  /** Present only when the `ostomy` value changed (and the ostomy/bowel module overrides were cleared). */
  checkInsNowAskAbout?: CheckInsNowAskAbout;
}

export interface ProfileServiceDeps {
  profile: ProfileRepository;
  settings: SettingsStore;
  meta: MetaStore;
  uow: UnitOfWork;
  events: EventBus<DomainEvent>;
  clock: Clock;
  ids: IdGenerator;
}

const EMPTY_PROFILE: EntityInput<PatientProfile> = {
  id: PATIENT_PROFILE_ID,
  allergies: [],
  intolerances: [],
  preferences: [],
  careTeam: [],
};

/** Drops keys whose value is `undefined`, so clearing a field removes it from the stored row. */
function withoutUndefined<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}

export class ProfileService {
  constructor(private readonly deps: ProfileServiceDeps) {}

  private today(): string {
    return localDateOf(this.deps.clock.now(), this.deps.clock.tz());
  }

  /**
   * Merged, normalised, clock-validated candidate row. Called inside the write transaction; throwing
   * `ProfileValidationError` aborts it, so nothing is written.
   */
  protected candidate(current: PatientProfile | undefined, patch: ProfilePatch): EntityInput<PatientProfile> {
    const base: EntityInput<PatientProfile> = current ?? EMPTY_PROFILE;
    const merged = normalizeProfileFields(withoutUndefined({ ...base, ...patch, id: PATIENT_PROFILE_ID })) as EntityInput<PatientProfile>;
    // `surgeryDate ≤ today` is checked when the date is entered or changed; a stored date that is "ahead" only because
    // the device zone changed (travel) must not block unrelated writes (review 002 #2). Date-order rules always apply.
    const surgeryDateChanged = merged.surgeryDate !== current?.surgeryDate;
    const issues = validateProfileAgainstToday(merged, this.today()).filter(
      (issue) => issue !== PROFILE_DATE_ISSUES.surgeryAfterToday || surgeryDateChanged,
    );
    if (issues.length > 0) throw new ProfileValidationError(issues);
    // `tz` is refreshed on each update (spec 002 §Data).
    return { ...merged, tz: this.deps.clock.tz() };
  }

  private async advanceStep(step: OnboardingStep): Promise<void> {
    const current = (await this.deps.meta.get('onboardingStep')) ?? 0;
    if (step > current) await this.deps.meta.set('onboardingStep', step);
  }

  /**
   * Saves one setup step's fields (none when skipping) and records the step (AC7, AC20). Creates the profile row with
   * empty lists if absent. An empty patch on an existing row writes no profile version (nothing changed) but still
   * advances `meta.onboardingStep`. `'stage'` records step 3 only (its data is saved by DietStageService, spec 003):
   * pass `{}`.
   */
  async saveSetupStep(step: SetupStep, patch: ProfilePatch = {}): Promise<PatientProfile> {
    if (step === 'stage' && Object.keys(patch).length > 0) throw new TypeError('The stage step saves no profile fields');
    // Read inside the transaction so overlapping writes never start from a stale snapshot (review 002 #1).
    const { row, wrote } = await this.deps.uow.run(['profile', 'meta', 'changes'], async () => {
      const current = await this.deps.profile.get();
      const writeProfile = current === undefined || Object.keys(patch).length > 0;
      // `current` is only undefined when `writeProfile`, so one of the two branches always yields a row.
      const saved = writeProfile ? await this.deps.profile.put(this.candidate(current, patch)) : (current as PatientProfile);
      await this.advanceStep(SETUP_STEP_INDEX[step]);
      return { row: saved, wrote: writeProfile };
    });
    if (wrote) this.deps.events.emit({ type: 'profile.updated' });
    return row;
  }

  /** End of step 5 (AC21): sets `onboardingCompletedAt = clock.now()` and `meta.onboardingStep = 5`. */
  async completeOnboarding(): Promise<void> {
    await this.deps.uow.run(['profile', 'meta', 'changes'], async () => {
      const current = await this.deps.profile.get();
      await this.deps.profile.put({ ...this.candidate(current, {}), onboardingCompletedAt: this.deps.clock.now().toISOString() });
      await this.advanceStep(5);
    });
    this.deps.events.emit({ type: 'profile.updated' });
  }

  /**
   * Later edits from `/more/profile` (AC32–AC34). Same validation as setup; `undefined` clears a field. Writes one
   * profile version; when the `ostomy` value changes, the `settings.modules.ostomy` / `.bowel` overrides are removed in
   * the same transaction so the profile-derived defaults apply again. Emits `profile.updated` (and `settings.updated`
   * when overrides were removed) after commit.
   */
  async update(input: ProfilePatch): Promise<ProfileUpdateResult> {
    const { profile, overridesCleared, ostomyChanged } = await this.deps.uow.run(['profile', 'settings', 'changes'], async () => {
      const current = await this.deps.profile.get();
      const candidate = this.candidate(current, input);
      const ostomyChanged = candidate.ostomy !== current?.ostomy;
      const saved = await this.deps.profile.put(candidate);
      let cleared = false;
      if (ostomyChanged) {
        const settings = await this.deps.settings.get();
        if ('ostomy' in settings.modules || 'bowel' in settings.modules) {
          const modules = { ...settings.modules };
          delete modules.ostomy;
          delete modules.bowel;
          // Metadata on `settings` is re-stamped by the base repository.
          await this.deps.settings.put({ ...settings, modules });
          cleared = true;
        }
      }
      return { profile: saved, overridesCleared: cleared, ostomyChanged };
    });
    this.deps.events.emit({ type: 'profile.updated' });
    if (overridesCleared) this.deps.events.emit({ type: 'settings.updated' });
    if (!ostomyChanged) return { profile };
    return { profile, checkInsNowAskAbout: hasOstomy(profile) ? 'ostomy' : 'bowel' };
  }

  /** Writes the profile with a new care-team list (one profile version, one change row) and emits after commit. */
  private async writeCareTeam(change: (team: CareTeamMember[]) => CareTeamMember[] | undefined): Promise<void> {
    const wrote = await this.deps.uow.run(['profile', 'changes'], async () => {
      const current = await this.deps.profile.get();
      const next = change([...(current?.careTeam ?? [])]);
      if (next === undefined) return false;
      await this.deps.profile.put(this.candidate(current, { careTeam: next }));
      return true;
    });
    if (wrote) this.deps.events.emit({ type: 'profile.updated' });
  }

  private static indexOf(team: CareTeamMember[], id: string): number {
    const index = team.findIndex((member) => member.id === id);
    if (index < 0) throw new EntityNotFoundError('careTeam', id);
    return index;
  }

  /** Appends a member with a new UUID (AC15). Throws `CareTeamFullError` at 20 members. Returns the new id. */
  async addCareMember(member: CareTeamMemberFields): Promise<string> {
    const id = this.deps.ids.uuid();
    await this.writeCareTeam((team) => {
      if (team.length >= PROFILE_LIMITS.careTeam) throw new CareTeamFullError();
      return [...team, { ...member, id } as CareTeamMember];
    });
    return id;
  }

  /** Replaces a member's name, role and phone; keeps its id and position. */
  async updateCareMember(id: string, member: CareTeamMemberFields): Promise<void> {
    await this.writeCareTeam((team) => {
      const index = ProfileService.indexOf(team, id);
      team[index] = { ...member, id } as CareTeamMember;
      return team;
    });
  }

  /** Moves a member one place (AC16). At the top/bottom edge it is a no-op (no write). */
  async moveCareMember(id: string, direction: 'up' | 'down'): Promise<void> {
    await this.writeCareTeam((team) => {
      const index = ProfileService.indexOf(team, id);
      const target = direction === 'up' ? index - 1 : index + 1;
      if (target < 0 || target >= team.length) return undefined;
      const [moved] = team.splice(index, 1);
      // `index` was found above, so splice removed exactly one member.
      team.splice(target, 0, moved as CareTeamMember);
      return team;
    });
  }

  /** Removes a member (AC17). `undo()` puts the same member (same id) back at its original position. */
  async removeCareMember(id: string): Promise<{ undo(): Promise<void> }> {
    let removed: { member: CareTeamMember; index: number } | undefined;
    await this.writeCareTeam((team) => {
      const index = ProfileService.indexOf(team, id);
      const [member] = team.splice(index, 1);
      removed = { member: member as CareTeamMember, index };
      return team;
    });
    return {
      undo: async () => {
        const entry = removed;
        if (entry === undefined) return;
        await this.writeCareTeam((team) => {
          if (team.some((m) => m.id === entry.member.id)) return undefined;
          if (team.length >= PROFILE_LIMITS.careTeam) throw new CareTeamFullError();
          team.splice(Math.min(entry.index, team.length), 0, entry.member);
          return team;
        });
      },
    };
  }

  /** Hides a Today card permanently (AC37–AC39). Idempotent; `meta` only (not change-logged, never exported). */
  async dismissCard(cardId: string): Promise<void> {
    await this.deps.uow.run(['meta'], async () => {
      const dismissed = (await this.deps.meta.get('ui.dismissedCards')) ?? [];
      if (!dismissed.includes(cardId)) await this.deps.meta.set('ui.dismissedCards', [...dismissed, cardId]);
    });
  }

  /**
   * Called by the import flow (spec 007) after a successful restore (AC2): a restored profile without
   * `onboardingCompletedAt` gets it set to `clock.now()` → `/today`; no profile → `/setup/surgery`.
   */
  async ensureOnboardingCompletedAfterImport(): Promise<LandingRoute> {
    const result = await this.deps.uow.run(['profile', 'changes'], async () => {
      const current = await this.deps.profile.get();
      if (current === undefined) return { route: '/setup/surgery' as const, wrote: false };
      if (current.onboardingCompletedAt !== undefined) return { route: '/today' as const, wrote: false };
      // Metadata on `current` is re-stamped by the base repository; imported dates are not re-validated against today.
      await this.deps.profile.put({ ...current, onboardingCompletedAt: this.deps.clock.now().toISOString() });
      return { route: '/today' as const, wrote: true };
    });
    if (result.wrote) this.deps.events.emit({ type: 'profile.updated' });
    return result.route;
  }
}
