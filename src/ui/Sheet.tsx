import { useEffect, useId, useRef, type ReactNode, type TouchEvent } from 'react';
import { buttonClass } from './classes';

export interface SheetProps {
  open: boolean;
  title: string;
  closeLabel: string;
  onClose(): void;
  children?: ReactNode;
}

const SWIPE_CLOSE_PX = 80;
const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * Bottom sheet (UX §3.5, §8): modal dialog; focus moves to the title on open, is trapped inside, and returns to the
 * element that had focus when it opened. Closes via Esc, scrim tap, swipe-down on the handle, or the Close button.
 */
export function Sheet({ open, title, closeLabel, onClose, children }: SheetProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const invokerRef = useRef<HTMLElement | null>(null);
  const touchStartY = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!open) return;
    invokerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    titleRef.current?.focus();
    return () => {
      invokerRef.current?.focus();
    };
  }, [open]);

  // Esc closes; Tab / Shift+Tab cycle within the sheet (focus trap).
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !panelRef.current) return;
      const focusable = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === titleRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const onTouchStart = (event: TouchEvent) => {
    touchStartY.current = event.touches[0]?.clientY;
  };
  const onTouchEnd = (event: TouchEvent) => {
    const start = touchStartY.current;
    const end = event.changedTouches[0]?.clientY;
    touchStartY.current = undefined;
    if (start !== undefined && end !== undefined && end - start > SWIPE_CLOSE_PX) onClose();
  };

  return (
    <div className="fixed inset-0 z-20 flex items-end justify-center">
      <div
        className="absolute inset-0 animate-fade bg-scrim"
        data-testid="sheet-scrim"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        className="relative max-h-[90dvh] w-full max-w-content animate-sheet overflow-y-auto rounded-t-panel bg-card px-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] text-foreground shadow-xl motion-reduce:animate-fade"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div
          className="flex justify-center py-3"
          data-testid="sheet-handle"
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          aria-hidden="true"
        >
          <span className="h-1 w-10 rounded-full bg-input" />
        </div>
        <h2 id={titleId} ref={titleRef} className="mb-4 text-title" tabIndex={-1}>
          {title}
        </h2>
        <div className="mb-4">{children}</div>
        <button type="button" className={`${buttonClass('secondary')} w-full`} onClick={onClose}>
          {closeLabel}
        </button>
      </div>
    </div>
  );
}
