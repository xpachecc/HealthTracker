// Forbidden (AC6): zero-argument new Date() in domain/. Linted as src/domain/x.ts.
// Only the zero-argument call must fail; constructing a Date from a value is allowed.
export const current = (): Date => new Date();
export const parsed = (iso: string): Date => new Date(iso);
