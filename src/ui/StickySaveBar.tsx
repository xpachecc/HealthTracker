import { useId } from 'react';

export interface StickySaveBarProps {
  label: string;
  onSave(): void;
  /** When set, Save is disabled and this reason is shown inline ("Add at least one food"). */
  disabledReason?: string;
  secondary?: { label: string; onClick(): void };
}

/** Bottom-anchored full-width 56 px primary button with an optional secondary text button (UX §3.5). */
export function StickySaveBar({ label, onSave, disabledReason, secondary }: StickySaveBarProps) {
  const reasonId = useId();
  return (
    <div className="ui-sticky-save">
      {disabledReason && (
        <p id={reasonId} className="ui-sticky-save__reason t-meta">
          {disabledReason}
        </p>
      )}
      <div className="ui-sticky-save__actions">
        {secondary && (
          <button type="button" className="ui-button ui-button--text" onClick={secondary.onClick}>
            {secondary.label}
          </button>
        )}
        <button
          type="button"
          className="ui-button ui-button--primary"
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
