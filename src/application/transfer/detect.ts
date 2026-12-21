// Import step 2 (spec 007 B3, AC15/AC16): decides whether a picked file is a HealthTracker backup this build can read,
// before any upgrade or validation. Pure; never reads field values beyond `format` and `exportVersion`.
import { CURRENT_EXPORT_VERSION, EXPORT_FORMAT } from '../../domain/schemas/export-envelope';

/** Largest file the importer reads (AC15: "exceeds 50 MB"). */
export const MAX_IMPORT_BYTES = 50 * 1024 * 1024;

/** A parsed file whose `format` and `exportVersion` are acceptable; the rest is still unvalidated. */
export interface VersionedEnvelope {
  format: typeof EXPORT_FORMAT;
  exportVersion: number;
  [key: string]: unknown;
}

export type DetectResult =
  | { kind: 'invalid' }
  | { kind: 'newer'; exportVersion: number }
  | { kind: 'ok'; exportVersion: number; envelope: VersionedEnvelope };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * `invalid` when the file is larger than 50 MB, not JSON, not an object with `format: 'healthtracker-export'`, or its
 * `exportVersion` is not an integer ≥ 1; `newer` when the version is above `CURRENT_EXPORT_VERSION`; otherwise `ok`.
 */
export function detect(text: string, size: number): DetectResult {
  if (size > MAX_IMPORT_BYTES) return { kind: 'invalid' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { kind: 'invalid' };
  }
  return detectParsed(parsed);
}

/** The `format` / `exportVersion` checks of `detect` on an already-parsed value (e.g. a stored snapshot payload). */
export function detectParsed(parsed: unknown): DetectResult {
  if (!isRecord(parsed) || parsed.format !== EXPORT_FORMAT) return { kind: 'invalid' };
  const version = parsed.exportVersion;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) return { kind: 'invalid' };
  if (version > CURRENT_EXPORT_VERSION) return { kind: 'newer', exportVersion: version };
  return { kind: 'ok', exportVersion: version, envelope: { ...parsed, format: EXPORT_FORMAT, exportVersion: version } };
}
