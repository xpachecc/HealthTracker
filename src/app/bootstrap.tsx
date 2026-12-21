// Startup wiring (added to 001-D3 by user decision 2026-10-24): open the database, build the services, start the
// lifecycle triggers, render the app. Open failures go to the full-screen paths the spec describes.
import { createRoot, type Root } from 'react-dom/client';
import type { Clock } from '../application/ports/clock';
import type { IdGenerator } from '../application/ports/ids';
import { createFlagReader } from '../application/modules/feature-flags';
import type { HealthDb } from '../db/database';
import { DatabaseUpgradeError, SnapshotFailedError, StorageUnavailableError } from '../db/errors';
import { openDatabase, type DbDependencies } from '../db/open';
import { readRecoveryEnvelope } from '../db/recovery';
import { watchVersionChange } from '../db/version-change';
import { DB_NAME } from '../db/versions/v1';
import { createFileSink } from '../infra/file-sink';
import { cryptoIds } from '../infra/crypto-ids';
import { systemClock } from '../infra/system-clock';
import { App } from './App';
import { ErrorFallback } from './ErrorBoundary';
import { startLifecycle } from './lifecycle';
import { createDevLogger } from './log';
import { pwaUpdates } from './pwa/register';
import { createAppServices, type AppEnv, type AppServices } from './services';
import { RecoveryScreen } from './shell/RecoveryScreen';
import { StorageUnavailableScreen } from './shell/StorageUnavailableScreen';

export interface BootstrapOptions {
  clock?: Clock;
  ids?: IdGenerator;
  env?: AppEnv;
  dbName?: string;
  dependencies?: DbDependencies;
  root?: Root;
}

export type BootstrapResult =
  | { status: 'ready'; db: HealthDb; services: AppServices; stop(): void; root: Root }
  | { status: 'storage_unavailable'; root: Root }
  | { status: 'upgrade_failed'; root: Root }
  | { status: 'failed'; root: Root };

export const defaultEnv = (): AppEnv => ({
  locale: navigator.language,
  appVersion: import.meta.env.APP_VERSION ?? '0.0.0',
  flags: createFlagReader(),
  log: createDevLogger(),
});

export async function bootstrap(container: HTMLElement, opts: BootstrapOptions = {}): Promise<BootstrapResult> {
  const root = opts.root ?? createRoot(container);
  const clock = opts.clock ?? systemClock;
  const ids = opts.ids ?? cryptoIds;
  const env = opts.env ?? defaultEnv();
  try {
    const db = await openDatabase({
      locale: env.locale,
      clock,
      ids,
      appVersion: env.appVersion,
      ...(opts.dbName === undefined ? {} : { name: opts.dbName }),
      ...(opts.dependencies === undefined ? {} : { dependencies: opts.dependencies }),
    });
    const staleTab = watchVersionChange(db);
    const services = await createAppServices({ db, clock, ids, env });
    services.tabs.register();
    const stop = startLifecycle({ events: services.events, reconciler: services.reconciler, clock });
    pwaUpdates.register();
    root.render(<App services={services} staleTab={staleTab} />);
    return { status: 'ready', db, services, stop, root };
  } catch (error) {
    if (error instanceof DatabaseUpgradeError || error instanceof SnapshotFailedError) {
      const name = opts.dbName ?? DB_NAME;
      root.render(
        <RecoveryScreen
          readEnvelope={() => readRecoveryEnvelope({ name, clock, appVersion: env.appVersion, dependencies: opts.dependencies })}
          fileSink={createFileSink()}
          clock={clock}
        />,
      );
      return { status: 'upgrade_failed', root };
    }
    if (error instanceof StorageUnavailableError) {
      root.render(<StorageUnavailableScreen />);
      return { status: 'storage_unavailable', root };
    }
    env.log?.({ event: 'startup_failed' });
    root.render(<ErrorFallback onReload={() => window.location.reload()} />);
    return { status: 'failed', root };
  }
}
