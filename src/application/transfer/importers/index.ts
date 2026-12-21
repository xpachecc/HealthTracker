// Ordered export-format upgrade steps (ADR-0006, spec 007 §Versioning rules). Step `i` upgrades `exportVersion i + 1`
// to `i + 2`; each later spec that changes an exported shape adds `v{N}-to-v{N+1}.ts` here (pure, total, tested with a
// golden file). Empty while `CURRENT_EXPORT_VERSION` is 1.
import type { VersionedEnvelope } from '../detect';

export type ImporterStep = (envelope: VersionedEnvelope) => VersionedEnvelope;

export const IMPORTER_STEPS: readonly ImporterStep[] = [];
