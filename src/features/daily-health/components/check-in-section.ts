// The shape of a check-in section contributed through the module registry (`checkInSections[].section`, spec 006
// §Technical Design). Sections read the form's values and record changes through `set` (useCheckIn).
import type { ComponentType } from 'react';
import type { CheckInValues } from '../hooks/useCheckIn';
import type { DailyHealthPatch } from '../../../application/daily-health/daily-health-service';
import type { FluidDisplayUnit } from '../../../domain/reference/units';
import type { LocalDateString } from '../../../domain/schemas/common';

/** Display settings a section summary may need (e.g. the fluid unit for volumes). */
export interface CheckInSummaryContext {
  fluidUnit: FluidDisplayUnit;
}

export interface CheckInSectionProps {
  date: LocalDateString;
  values: CheckInValues;
  set(partial: DailyHealthPatch): void;
}

export interface CheckInSection {
  /** Section heading, e.g. "Sleep". */
  heading: string;
  Component: ComponentType<CheckInSectionProps>;
  /** Leave out the card: 0–10 scales need the full width for 48 px cells. */
  fullWidth?: boolean;
  /** Collapsed summary text after the heading ("7.5 h · Good"), or undefined when the section is empty. */
  summary(values: CheckInValues, context: CheckInSummaryContext): string | undefined;
}
