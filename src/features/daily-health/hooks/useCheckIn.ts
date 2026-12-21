// `useCheckIn(date)` (spec 006 B1/B2, AC3, AC27, AC32): the check-in form's data hook. Reads the date's live row with
// `useLiveQuery`; `set(partial)` shows the change at once and writes it through `DailyHealthService.patch` 500 ms
// after the last change (one debounce per form; writes are serialized). `finish()` flushes the pending patch, then runs
// `DailyHealthService.finish` (red flags + `dailyHealth.saved`) and hands the result to `onFinish` (the notice API).
// `finish` runs on Done (always), and on route leave (unmount) and `visibilitychange → hidden` when something changed
// since the last finish. The date is the route's date and never changes across midnight. No health data is logged.
import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useServices } from '../../../app/providers';
import type { CheckInFinishResult, DailyHealthPatch } from '../../../application/daily-health/daily-health-service';
import { clearBristolWhenNoBm } from '../../../domain/daily-health/field-rules';
import type { LocalDateString } from '../../../domain/schemas/common';
import { DAILY_HEALTH_MEASURE_KEYS, type DailyHealth } from '../../../domain/schemas/daily-health';

export const CHECKIN_PATCH_DEBOUNCE_MS = 500;

export type CheckInValues = DailyHealthPatch;

export interface UseCheckInResult {
  /** True once the stored row (or its absence) has been read. */
  loaded: boolean;
  /** The stored live row, if any. */
  row: DailyHealth | undefined;
  /** What the form shows: the stored measures with the not-yet-saved changes applied. */
  values: CheckInValues;
  /** Records a change (a key with `undefined` clears that field); saved 500 ms after the last change. */
  set(partial: DailyHealthPatch): void;
  /** Writes any pending change now. */
  flush(): Promise<void>;
  /** Flushes, evaluates red flags and emits `dailyHealth.saved` (Done). */
  finish(): Promise<CheckInFinishResult>;
  /** True after a save failed (the change stays on screen; nothing is logged). */
  saveFailed: boolean;
}

export interface UseCheckInOptions {
  /** Receives every `finish` result (Done, leave, hidden) — e.g. to show the red-flag notice. */
  onFinish?(result: CheckInFinishResult): void;
}

function measuresOf(row: DailyHealth | undefined): CheckInValues {
  const values: CheckInValues = {};
  if (row === undefined) return values;
  for (const key of DAILY_HEALTH_MEASURE_KEYS) {
    if (row[key] !== undefined) Object.assign(values, { [key]: row[key] });
  }
  return values;
}

export function useCheckIn(date: LocalDateString, options: UseCheckInOptions = {}): UseCheckInResult {
  const { repos, services } = useServices();
  const service = services.dailyHealth;
  const stored = useLiveQuery(async () => ({ row: await repos.dailyHealth.getByLocalDate(date) }), [repos, date]);
  const [overlay, setOverlay] = useState<DailyHealthPatch>({});
  const [saveFailed, setSaveFailed] = useState(false);
  const pending = useRef<DailyHealthPatch | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const dirty = useRef(false);
  const onFinish = useRef(options.onFinish);
  useEffect(() => {
    onFinish.current = options.onFinish;
  }, [options.onFinish]);

  const flush = useCallback((): Promise<void> => {
    clearTimeout(timer.current);
    timer.current = undefined;
    const patch = pending.current;
    pending.current = undefined;
    if (patch !== undefined) {
      chain.current = chain.current.then(async () => {
        try {
          await service.patch(date, patch);
          setSaveFailed(false);
          // Drop overlay keys that this write stored, unless a newer change to them is pending.
          setOverlay((current) => {
            const next = { ...current };
            for (const key of Object.keys(patch)) {
              if (pending.current === undefined || !(key in pending.current))
                delete next[key as keyof DailyHealthPatch];
            }
            return next;
          });
        } catch {
          setSaveFailed(true);
        }
      });
    }
    return chain.current;
  }, [service, date]);

  const set = useCallback(
    (partial: DailyHealthPatch) => {
      const change = 'bmCount' in partial ? clearBristolWhenNoBm(partial) : partial;
      dirty.current = true;
      pending.current = { ...pending.current, ...change };
      setOverlay((current) => ({ ...current, ...change }));
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), CHECKIN_PATCH_DEBOUNCE_MS);
    },
    [flush],
  );

  const finish = useCallback(async (): Promise<CheckInFinishResult> => {
    dirty.current = false;
    await flush();
    const result = await service.finish(date);
    onFinish.current?.(result);
    return result;
  }, [flush, service, date]);

  // Route leave and app hidden: flush, then finish when something changed since the last finish (AC27).
  useEffect(() => {
    const finishIfDirty = () => {
      if (dirty.current) void finish().catch(() => undefined);
      else void flush();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') finishIfDirty();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      finishIfDirty();
    };
  }, [finish, flush]);

  const row = stored?.row;
  return {
    loaded: stored !== undefined,
    row,
    values: { ...measuresOf(row), ...overlay },
    set,
    flush,
    finish,
    saveFailed,
  };
}
