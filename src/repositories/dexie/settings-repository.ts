import { SETTINGS_ID, SettingsSchema, type Settings } from '../../domain/schemas/settings';
import { defaultUnitsFor } from '../../domain/settings/default-units';
import type { RepositoryContext } from './base-repository';
import { DexieSingletonRepository } from './singleton-repository';

export const SETTINGS_SCHEMA_VERSION = 1;

/** Settings singleton. `get()` falls back to the defaults (locale units, schema defaults) when no row exists. */
export class SettingsRepository extends DexieSingletonRepository<Settings> {
  constructor(
    private readonly context: RepositoryContext,
    private readonly locale: string,
  ) {
    super(context, { table: 'settings', schema: SettingsSchema, schemaVersion: SETTINGS_SCHEMA_VERSION }, SETTINGS_ID);
  }

  override async get(): Promise<Settings> {
    return (await super.get()) ?? this.defaults();
  }

  /** Default settings for this device's locale (not persisted). */
  defaults(): Settings {
    const now = this.context.clock.now().toISOString();
    return SettingsSchema.parse({
      id: SETTINGS_ID,
      createdAt: now,
      updatedAt: now,
      tz: this.context.clock.tz(),
      schemaVersion: SETTINGS_SCHEMA_VERSION,
      units: defaultUnitsFor(this.locale),
    });
  }
}
