// Import step 3 (spec 007 B3): runs the pure importer chain from the file's `exportVersion` to the current one.
// `upgrade(envelope) = steps.slice(envelope.exportVersion - 1).reduce((e, f) => f(e), envelope)` (spec 007 §Versioning).
import type { VersionedEnvelope } from './detect';
import { IMPORTER_STEPS, type ImporterStep } from './importers';

export function upgrade(
  envelope: VersionedEnvelope,
  steps: readonly ImporterStep[] = IMPORTER_STEPS,
): VersionedEnvelope {
  return steps.slice(envelope.exportVersion - 1).reduce((current, step) => step(current), envelope);
}
