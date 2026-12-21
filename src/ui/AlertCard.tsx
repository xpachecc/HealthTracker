import type { ReactNode } from 'react';

export interface AlertCardProps {
  /**
   * `info` = stage note (UX §3.5): ⓘ, `--info-*` tokens, 4 px left rule. `care` = red-flag care notice (spec 005,
   * UX §3.5/§6.6): ♡, `--care-*` tokens, 4 px left rule plus a 1 px outline; compact, non-modal.
   */
  variant: 'info' | 'care';
  /** Visually hidden prefix for screen readers ("Note", "Care note"). */
  label: string;
  children: ReactNode;
}

const ICONS = { info: 'ⓘ', care: '♡' } as const;

/** Informative note card; never blocks anything (UX §3.5 AlertCard). */
export function AlertCard({ variant, label, children }: AlertCardProps) {
  return (
    <div className={`ui-alert-card ui-alert-card--${variant}`}>
      <span className="ui-alert-card__icon" aria-hidden="true">
        {ICONS[variant]}
      </span>
      <div className="ui-alert-card__body">
        <span className="ui-visually-hidden">{label}: </span>
        {children}
      </div>
    </div>
  );
}
