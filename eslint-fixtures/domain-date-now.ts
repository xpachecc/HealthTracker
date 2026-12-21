// Forbidden (AC6): domain/ reading the clock via Date.now. Linted as src/domain/x.ts; both lines must fail.
export const now = (): number => Date.now();
export const nowFn = Date.now;
