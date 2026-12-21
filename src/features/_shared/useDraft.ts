// Draft autosave (spec 001 G8, AC35–AC36; UX rule "never lose a half-entered form"). One draft per form id, written
// through DraftRepository 500 ms after the last change; no age-based purge.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useServices } from '../../app/providers';

export const DRAFT_DEBOUNCE_MS = 500;

export interface UseDraftResult<T> {
  /** The draft stored when the form opened (undefined if none, or until it has loaded). */
  draft: T | undefined;
  /** When that draft was last written — for "Continue your … from <time>?". */
  updatedAt: string | undefined;
  /** True once the stored draft (or its absence) has been read. */
  loaded: boolean;
  /** Records the form's current values; written to the drafts table 500 ms after the last call. */
  save(data: T): void;
  /** Deletes the draft (call on explicit discard and after the entry is saved). */
  discard(): Promise<void>;
}

export function useDraft<T = unknown>(formId: string): UseDraftResult<T> {
  const { repos } = useServices();
  const drafts = repos.drafts;
  const [stored, setStored] = useState<{ draft: T | undefined; updatedAt: string | undefined; loaded: boolean }>({
    draft: undefined,
    updatedAt: undefined,
    loaded: false,
  });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pending = useRef<{ data: T } | undefined>(undefined);

  useEffect(() => {
    let active = true;
    void drafts.get(formId).then((row) => {
      if (active) setStored({ draft: row?.data as T | undefined, updatedAt: row?.updatedAt, loaded: true });
    });
    return () => {
      active = false;
    };
  }, [drafts, formId]);

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = undefined;
    const next = pending.current;
    pending.current = undefined;
    if (next) void drafts.put(formId, next.data);
  }, [drafts, formId]);

  // Never drop the last keystrokes: write any pending change when the form unmounts.
  useEffect(() => flush, [flush]);

  const save = useCallback(
    (data: T) => {
      pending.current = { data };
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, DRAFT_DEBOUNCE_MS);
    },
    [flush],
  );

  const discard = useCallback(async () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    pending.current = undefined;
    await drafts.delete(formId);
    setStored({ draft: undefined, updatedAt: undefined, loaded: true });
  }, [drafts, formId]);

  return { draft: stored.draft, updatedAt: stored.updatedAt, loaded: stored.loaded, save, discard };
}
