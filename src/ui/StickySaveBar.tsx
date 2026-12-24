import { useId, type Ref } from 'react';
import { buttonClass, metaClass, saveBarClass } from './classes';

export interface StickySaveBarProps {
  label: string;
  onSave(): void;
  /** When set, Save is disabled and this reason is shown inline ("Add at least one food"). */
  disabledReason?: string;
  secondary?: { label: string; onClick(): void };
  /** The Save button, for screens that open with focus on it. */
  saveRef?: Ref<HTMLButtonElement>;
}

/** Bottom-anchored full-width 56 px primary button with an optional secondary text button (UX §3.5). */
export function StickySaveBar({ label, onSave, disabledReason, secondary, saveRef }: StickySaveBarProps) {
  const reasonId = useId();
  return (
    <div className={saveBarClass}>
      {disabledReason && (
        <p id={reasonId} className={`${metaClass} mb-2`}>
          {disabledReason}
        </p>
      )}
      <div className="flex items-center gap-2">
        {secondary && (
          <button type="button" className={`${buttonClass('text')} max-w-1/2 flex-none`} onClick={secondary.onClick}>
            {secondary.label}
          </button>
        )}
        <button
          ref={saveRef}
          type="button"
          className={buttonClass('primary')}
          onClick={onSave}
          disabled={disabledReason !== undefined}
          aria-describedby={disabledReason ? reasonId : undefined}
        >
          {label}
        </button>
      </div>
    </div>
  );
}
