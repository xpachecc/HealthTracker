// User-facing strings for the ostomy feature (ADR-0013). Checked by `npm run lint:copy`. Consistency labels are
// verbatim from spec 006 AC13.
import type { OstomyConsistency } from '../../domain/reference/ostomy';

export const ostomyStrings = {
  /** "Output" chip labels (AC13), keyed by stored code. */
  consistency: {
    liquid: 'Watery',
    thick_liquid: 'Thick liquid',
    paste: 'Paste-like',
    formed: 'Formed',
  } satisfies Record<OstomyConsistency, string>,
  /** "Ostomy output" check-in section (spec 006 AC13, UX §6.7 ostomy variant). */
  section: {
    heading: 'Ostomy output',
    bagEmptied: 'Bag emptied',
    output: 'Output',
    volume: (unit: string) => `Volume (optional, ${unit})`,
    checkValue: 'Check the value',
    /** Summary parts. */
    emptiedSummary: (count: number) => (count === 1 ? 'Emptied 1 time' : `Emptied ${count} times`),
    volumeSummary: (amount: string) => amount,
  },
  /** Fluid unit labels for the volume field. */
  unit: { ml: 'ml', fl_oz: 'fl oz' },
} as const;
