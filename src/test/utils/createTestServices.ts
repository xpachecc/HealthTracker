// Test composition root: real Dexie on fake-indexeddb (unique DB per call), FixedClock, flags off unless requested.
import type { ReleaseFlag } from '../../application/modules/feature-flags';
import { createAppServices, type AppServices, type CreateAppServicesInput } from '../../app/services';
import type { HealthDb } from '../../db/database';
import { openDatabase } from '../../db/open';
import { FixedClock } from './FixedClock';

export interface TestServices extends AppServices {
  db: HealthDb;
  clock: FixedClock;
  /** Closes and deletes the test database. */
  dispose(): Promise<void>;
}

export interface TestServicesOptions {
  locale?: string;
  clock?: FixedClock;
  flags?: ReleaseFlag[];
  /** Port overrides (e.g. a FileSink stub). */
  ports?: CreateAppServicesInput['ports'];
}

export async function createTestServices(opts: TestServicesOptions = {}): Promise<TestServices> {
  const clock = opts.clock ?? new FixedClock();
  const ids = { uuid: () => crypto.randomUUID() };
  const locale = opts.locale ?? 'en-US';
  const db = await openDatabase({ name: `test-services-${crypto.randomUUID()}`, locale, clock, ids, appVersion: '0.0.0-test' });
  const flags = opts.flags ?? [];
  const services = await createAppServices({
    db,
    clock,
    ids,
    env: { locale, appVersion: '0.0.0-test', flags: (flag) => flags.includes(flag) },
    ports: opts.ports,
  });
  return {
    ...services,
    clock,
    db,
    dispose: async () => {
      // Test files call dispose() in their own afterEach, which runs before RTL's automatic cleanup (hooks run as a
      // stack), so a still-mounted app's live queries could hit the closed database. Unmount first (jsdom only).
      if (typeof document !== 'undefined') (await import('@testing-library/react')).cleanup();
      // A `profile.updated` / `settings.updated` event starts a module-registry refresh that reads the database without
      // being awaited by the test; let it settle first, or it rejects with DatabaseClosedError after the test ends.
      await new Promise((resolve) => setTimeout(resolve, 0));
      await services.modules.refresh();
      db.close();
      await db.delete();
    },
  };
}
