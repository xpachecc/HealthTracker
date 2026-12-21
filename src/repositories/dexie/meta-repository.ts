import type { HealthDb } from '../../db/database';
import { ONBOARDING_STEPS, type MetaKey, type MetaStore, type MetaValueMap } from '../types';

export type { MetaKey };

/** Rejects values that break the typed contract of the spec 002 keys (the 001 keys are written by trusted code only). */
function assertValid(key: MetaKey, value: unknown): void {
  if (key === 'onboardingStep' && !(ONBOARDING_STEPS as readonly unknown[]).includes(value)) {
    throw new RangeError('meta.onboardingStep must be an integer 0–5');
  }
  if (key === 'seedVersion' && !(typeof value === 'number' && Number.isInteger(value) && value >= 1)) {
    throw new RangeError('meta.seedVersion must be an integer ≥ 1');
  }
  if (key === 'ui.dismissedCards' && !(Array.isArray(value) && value.every((id) => typeof id === 'string'))) {
    throw new TypeError('meta["ui.dismissedCards"] must be a string array');
  }
}

/** Typed access to the `meta` infrastructure table (not change-logged, never exported). */
export class MetaRepository implements MetaStore {
  constructor(private readonly db: HealthDb) {}

  async get<K extends MetaKey>(key: K): Promise<MetaValueMap[K] | undefined> {
    const row = await this.db.meta.get(key);
    return row?.value as MetaValueMap[K] | undefined;
  }

  async set<K extends MetaKey>(key: K, value: MetaValueMap[K]): Promise<void> {
    assertValid(key, value);
    await this.db.meta.put({ key, value });
  }
}
