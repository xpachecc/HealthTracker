// SettingsService (spec 001): validate → one transaction (settings + change log) → emit `settings.updated` after commit.
import { SETTINGS_ID, type Settings } from '../../domain/schemas/settings';
import type { MetadataKey, SingletonRepository, UnitOfWork } from '../../repositories/types';
import type { DomainEvent } from '../events/domain-events';
import type { EventBus } from '../events/event-bus';

/** The settings store always yields a value: the stored row or the locale defaults. */
export interface SettingsStore extends SingletonRepository<Settings> {
  get(): Promise<Settings>;
}

export type SettingsPatch = Partial<Omit<Settings, 'id' | MetadataKey>>;

export interface SettingsServiceDeps {
  settings: SettingsStore;
  uow: UnitOfWork;
  events: EventBus<DomainEvent>;
}

export class SettingsService {
  constructor(private readonly deps: SettingsServiceDeps) {}

  get(): Promise<Settings> {
    return this.deps.settings.get();
  }

  /** Applies a shallow patch. Display units are preferences only: stored entries are never modified. */
  async update(patch: SettingsPatch): Promise<Settings> {
    const saved = await this.deps.uow.run(['settings', 'changes'], async () => {
      const current = await this.deps.settings.get();
      // Metadata on `current` is re-stamped by the base repository.
      return this.deps.settings.put({ ...current, ...patch, id: SETTINGS_ID });
    });
    this.deps.events.emit({ type: 'settings.updated' });
    return saved;
  }

  /** Hides a built-in or custom symptom code from the symptom chips (spec 005 AC16, DM-005-5); idempotent. */
  hideSymptom(code: string): Promise<Settings> {
    return this.patchHidden((codes) => (codes.includes(code) ? undefined : [...codes, code]));
  }

  /** Shows a hidden symptom code again (spec 005 AC16); idempotent. */
  unhideSymptom(code: string): Promise<Settings> {
    return this.patchHidden((codes) => (codes.includes(code) ? codes.filter((hidden) => hidden !== code) : undefined));
  }

  /** Read-modify-write of `hiddenSymptomCodes` in one transaction; no write and no event when nothing changes. */
  private async patchHidden(next: (codes: string[]) => string[] | undefined): Promise<Settings> {
    const saved = await this.deps.uow.run(['settings', 'changes'], async () => {
      const current = await this.deps.settings.get();
      const codes = next(current.hiddenSymptomCodes);
      return codes === undefined
        ? undefined
        : this.deps.settings.put({ ...current, hiddenSymptomCodes: codes, id: SETTINGS_ID });
    });
    if (saved === undefined) return this.deps.settings.get();
    this.deps.events.emit({ type: 'settings.updated' });
    return saved;
  }
}
