// Typed `meta` infrastructure keys as seen by application services (DATA_MODEL §3.13). The key types are declared
// with the `MetaStore` contract in `repositories/types.ts` (repositories/ may not import application/); this module is
// the application-facing surface. `meta` is never exported and never change-logged.
export type { CheckInMetaValues, MetaKey, MetaStore, MetaValueMap, TransferMetaValues } from '../../repositories/types';

/** Spec 006 DM-006-3: last check-in red-flag evaluation instant (reconcile bookkeeping, AC27). */
export const LAST_CHECKIN_EVAL_AT = 'lastCheckInEvalAt' as const;

/** Spec 007 DM-007-1: last successful JSON export instant ("Last backup"). */
export const LAST_EXPORT_AT = 'lastExportAt' as const;

/** Spec 007 DM-007-1: last successful restore instant. */
export const LAST_IMPORT_AT = 'lastImportAt' as const;
