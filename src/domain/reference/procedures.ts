// Procedure reference (DATA_MODEL §2, spec 002 §Reference, ADR-0013). Codes are a persistent contract; labels are
// resolved from `features/profile/strings.ts` by key.
import { z } from 'zod';

export const PROCEDURE_CODES = ['lar', 'colectomy', 'apr', 'whipple', 'hysterectomy', 'other'] as const;
export const Procedure = z.enum(PROCEDURE_CODES);
export type Procedure = z.infer<typeof Procedure>;

export interface ProcedureReference {
  code: Procedure;
  /** Chip / summary label key, e.g. "LAR". */
  shortKey: string;
  /** Full-name key for the `meta` line, e.g. "Low anterior resection". */
  nameKey: string;
}

/** In display order (UX §6.1 chips). */
export const PROCEDURES: readonly ProcedureReference[] = PROCEDURE_CODES.map((code) => ({
  code,
  shortKey: `procedure.${code}.short`,
  nameKey: `procedure.${code}.name`,
}));

export function procedureReference(code: Procedure): ProcedureReference {
  const ref = PROCEDURES.find((p) => p.code === code);
  // PROCEDURES is built from PROCEDURE_CODES, so every code has an entry.
  if (ref === undefined) throw new RangeError(`Unknown procedure ${code}`);
  return ref;
}
