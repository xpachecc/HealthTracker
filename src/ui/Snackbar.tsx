import { useEffect, useRef } from 'react';

export interface SnackbarProps {
  message: string;
  /** At most one action ("Undo", "View"). */
  actionLabel?: string;
  onAction?(): void;
  onDismiss(): void;
  /** ≥ 10 s (UX §3.5). */
  durationMs?: number;
}

export const SNACKBAR_MIN_MS = 10_000;

/** Bottom snackbar (UX §3.5, §8): `role="status"`, ≥ 10 s, timer pauses while focused or hovered. */
export function Snackbar({ message, actionLabel, onAction, onDismiss, durationMs = SNACKBAR_MIN_MS }: SnackbarProps) {
  const remaining = useRef(Math.max(durationMs, SNACKBAR_MIN_MS));
  const startedAt = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const dismiss = useRef(onDismiss);
  useEffect(() => {
    dismiss.current = onDismiss;
  }, [onDismiss]);

  const resume = () => {
    clearTimeout(timer.current);
    startedAt.current = Date.now();
    timer.current = setTimeout(() => dismiss.current(), remaining.current);
  };
  const pause = () => {
    if (timer.current === undefined) return;
    clearTimeout(timer.current);
    timer.current = undefined;
    remaining.current = Math.max(0, remaining.current - (Date.now() - startedAt.current));
  };

  useEffect(() => {
    resume();
    return () => clearTimeout(timer.current);
    // Start once on mount; the timer is managed by pause/resume afterwards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className="fixed inset-x-4 bottom-[calc(var(--nav-height)+1rem+env(safe-area-inset-bottom,0px))] z-15 mx-auto flex max-w-content animate-fade items-center justify-between gap-4 rounded-panel bg-foreground px-4 py-2 text-background shadow-lg"
      role="status"
      onMouseEnter={pause}
      onMouseLeave={resume}
      onFocus={pause}
      onBlur={resume}
    >
      <span className="min-w-0 py-2">{message}</span>
      {actionLabel && onAction && (
        <button
          type="button"
          className="min-h-target min-w-target flex-none cursor-pointer rounded-control px-3 text-base font-semibold underline underline-offset-4"
          onClick={onAction}
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
