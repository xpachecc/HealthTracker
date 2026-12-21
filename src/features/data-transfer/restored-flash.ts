// The "Restored. …" message survives the landing navigation (the first-run guard may redirect while the restored
// profile settles, which drops router state). In memory only — counts, never entry content; not in the URL or storage.
type Counts = { meals: number; symptoms: number; checkIns: number };

let current: Counts | undefined;
const listeners = new Set<() => void>();

export const restoredFlash = {
  get: (): Counts | undefined => current,
  set(counts: Counts | undefined): void {
    current = counts;
    for (const listener of listeners) listener();
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
