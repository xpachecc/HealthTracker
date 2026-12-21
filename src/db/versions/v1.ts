// Dexie schema v1 — exactly DATA_MODEL §4 / spec 001 §Data. PERMANENT CONTRACT: after release these strings, table
// names and the version number never change without a version bump + migration (ADR-0011).
export const DB_NAME = 'healthtracker'; // parameterized later (ARCH §17)
export const version = 1;
export const stores = {
  profile: 'id, updatedAt',
  settings: 'id',
  dietStageEntries: 'id, startedAt, updatedAt',
  foods: 'id, nameKey, tolerance, lastUsedAt, seedKey, updatedAt',
  meals: 'id, eatenAt, localDate, *foodIds, updatedAt',
  reactions: 'id, observedAt, localDate, *mealIds, updatedAt',
  customSymptoms: 'id, nameKey, updatedAt',
  dailyHealth: 'id, localDate, updatedAt',
  exerciseSessions: 'id, startedAt, localDate, updatedAt',
  goals: 'id, status, updatedAt',
  alerts: 'id, createdAt, status, kind, refinementStatus, [relatedType+relatedId], updatedAt',
  changes: '++seq, [entity+entityId], at',
  meta: 'key',
  drafts: 'key, updatedAt',
  secrets: 'key',
  backups: 'id, createdAt',
} as const;
// v1 has no upgrade function (initial create). aiNoteCache arrives in Dexie v2 with the v3 release (ARCH §11.1).

export type TableName = keyof typeof stores;
