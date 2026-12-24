import type { ReactNode } from 'react';
import { Icon } from './Icon';

export interface AlertCardProps {
  /**
   * `info` = stage note (UX §3.5): info icon, `--info-*` tokens, 4 px left rule. `care` = red-flag care notice (spec 005,
   * UX §3.5/§6.6): heart icon, `--care-*` tokens, 4 px left rule plus a 1 px outline; compact, non-modal.
   */
  variant: 'info' | 'care';
  /** Visually hidden prefix for screen readers ("Note", "Care note"). */
  label: string;
  children: ReactNode;
}

const VARIANTS = {
  info: 'border-s-4 border-info-border bg-info text-info-foreground',
  // The outline is part of the care style; the extra end padding leaves room for the notice's Dismiss button.
  care: 'border border-s-4 border-care-border bg-care text-care-foreground [[data-slot=care-notice]_&]:pe-14',
} as const;

/** Informative note card; never blocks anything (UX §3.5 AlertCard). */
export function AlertCard({ variant, label, children }: AlertCardProps) {
  return (
    <div className={`flex gap-2.5 rounded-note px-3 py-3 ${VARIANTS[variant]}`}>
      <span className="mt-0.5 flex-none">
        <Icon name={variant} size={20} />
      </span>
      <div data-slot="alert-body" className="min-w-0 flex-1">
        <span className="sr-only">{label}: </span>
        {children}
      </div>
    </div>
  );
}
