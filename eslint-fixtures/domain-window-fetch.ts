// Forbidden (AC6): browser globals in domain/. Linted as src/domain/x.ts; each reference must fail.
export const width = (): number => window.innerWidth;
export const load = (url: string): Promise<Response> => fetch(url);
export const stored = (key: string): string | null => localStorage.getItem(key);
