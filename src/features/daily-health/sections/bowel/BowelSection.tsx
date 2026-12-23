// Bowel section, contributed by the `bowel` module (spec 006 AC10–AC12): "Bowel movements today" stepper (unset by
// default, 0–30), "Stool type (most typical today)" picker sheet (types 1–7) — hidden, and any stored type cleared,
// when the count is 0 — and "Passed gas?" Yes / No (tap the selected chip again to clear; no "Not sure").
import { useState } from 'react';
import { gasChoiceOf, gasTriState } from '../../../../domain/daily-health/field-rules';
import { isBristolType } from '../../../../domain/reference/bristol';
import { DAILY_HEALTH_LIMITS } from '../../../../domain/schemas/daily-health';
import type { CheckInSection, CheckInSectionProps } from '../../components/check-in-section';
import { NumberStepper } from '../../components/NumberStepper';
import { ToggleChips } from '../../components/ToggleChips';
import { dailyHealthStrings as s } from '../../strings';
import { BristolSheet } from './BristolSheet';
import { chipClass, labelClass } from '../../../../ui/classes';
import { Icon } from '../../../../ui/Icon';

export const GAS_OPTIONS = [
  { value: 'yes' as const, label: s.bowel.yes },
  { value: 'no' as const, label: s.bowel.no },
];

/** "Passed gas?" Yes / No chips over the shared `gasPassed` field (AC12; also used by the ostomy section). */
export function GasQuestion({ values, set }: Pick<CheckInSectionProps, 'values' | 'set'>) {
  const choice = gasChoiceOf(values.gasPassed);
  return (
    <>
      <span className={labelClass}>{s.bowel.gas}</span>
      <ToggleChips
        label={s.bowel.gas}
        options={GAS_OPTIONS}
        value={choice === 'unset' ? undefined : choice}
        onChange={(next) => set({ gasPassed: gasTriState(next ?? 'unset') })}
      />
    </>
  );
}

export function BowelSection({ values, set }: CheckInSectionProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const bristol = values.bristolType;
  return (
    <>
      <NumberStepper
        label={s.bowel.movements}
        value={values.bmCount}
        onChange={(bmCount) => set({ bmCount })}
        min={0}
        max={DAILY_HEALTH_LIMITS.bmCountMax}
        step={1}
      />
      {values.bmCount !== 0 && (
        <>
          <span className={labelClass} id="checkin-stool-type">
            {s.bowel.stoolType}
          </span>
          <button
            type="button"
            className={`${chipClass()} w-full justify-between text-start`}
            aria-labelledby="checkin-stool-type checkin-stool-type-value"
            aria-haspopup="dialog"
            onClick={() => setSheetOpen(true)}
          >
            <span id="checkin-stool-type-value">
              {bristol !== undefined && isBristolType(bristol)
                ? s.bowel.typeOption(bristol, s.bristol[bristol])
                : s.bowel.choose}
            </span>{' '}
            <Icon name="chevron-down" size={18} />
          </button>
          <BristolSheet
            open={sheetOpen}
            value={bristol}
            onChange={(bristolType) => set({ bristolType })}
            onClose={() => setSheetOpen(false)}
          />
        </>
      )}
      <GasQuestion values={values} set={set} />
    </>
  );
}

export const bowelSection: CheckInSection = {
  heading: s.bowel.heading,
  Component: BowelSection,
  summary: (values) => {
    const parts: string[] = [];
    if (values.bmCount !== undefined) parts.push(s.bowel.movementsSummary(values.bmCount));
    if (values.bristolType !== undefined) parts.push(s.bowel.typeSummary(values.bristolType));
    if (values.gasPassed !== undefined) parts.push(s.bowel.gasSummary(values.gasPassed));
    return parts.length === 0 ? undefined : parts.join(' · ');
  },
};
