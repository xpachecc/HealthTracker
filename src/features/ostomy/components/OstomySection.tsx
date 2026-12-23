// "Ostomy output" check-in section, contributed by the `ostomy` module (spec 006 AC13–AC15; UX §6.7 ostomy variant,
// D-6 resolution): "Bag emptied" stepper → `ostomyOutput.emptyings` (0–30), "Output" chips Watery · Thick liquid ·
// Paste-like · Formed → `ostomyOutput.consistency`, optional "Volume" in the user's fluid unit → `ostomyOutput.volumeMl`
// (stored as integer ml, 0–5,000; shown back in that unit), and "Passed gas?" → the shared `gasPassed`.
import { useState } from 'react';
import { volumeFromMl, volumeToMl } from '../../../domain/daily-health/field-rules';
import { OSTOMY_CONSISTENCY_CHIPS } from '../../../domain/reference/ostomy';
import type { FluidDisplayUnit } from '../../../domain/reference/units';
import { DAILY_HEALTH_LIMITS, type OstomyOutput } from '../../../domain/schemas/daily-health';
import {
  dailyHealthStrings,
  GasQuestion,
  NumberStepper,
  ToggleChips,
  type CheckInSection,
  type CheckInSectionProps,
} from '../../daily-health';
import { useSettings } from '../../settings';
import { ostomyStrings as s } from '../strings';
import { fieldClass, fieldErrorClass, fieldGroupClass, labelClass } from '../../../ui/classes';

const CONSISTENCY_OPTIONS = OSTOMY_CONSISTENCY_CHIPS.map((value) => ({ value, label: s.consistency[value] }));

/** Merges a sub-field change into `ostomyOutput` (an all-empty object is dropped by the service). */
function withOutput(current: OstomyOutput | undefined, change: Partial<OstomyOutput>): Partial<OstomyOutput> {
  return { ...current, ...change };
}

function VolumeField({
  volumeMl,
  unit,
  onChange,
}: {
  volumeMl: number | undefined;
  unit: FluidDisplayUnit;
  onChange(volumeMl: number | undefined): void;
}) {
  const [text, setText] = useState<string | undefined>(undefined);
  const [invalid, setInvalid] = useState(false);
  const shown = text ?? (volumeMl === undefined ? '' : String(volumeFromMl(volumeMl, unit)));
  const commit = () => {
    if (text === undefined) return;
    const trimmed = text.trim().replace(',', '.');
    setText(undefined);
    if (trimmed === '') {
      setInvalid(false);
      onChange(undefined);
      return;
    }
    const value = Number(trimmed);
    const ml = Number.isFinite(value) ? volumeToMl(value, unit) : Number.NaN;
    if (Number.isFinite(ml) && ml >= 0 && ml <= DAILY_HEALTH_LIMITS.volumeMlMax) {
      setInvalid(false);
      onChange(ml);
    } else {
      setText(trimmed);
      setInvalid(true);
    }
  };
  return (
    <label className={fieldGroupClass}>
      <span className={labelClass}>{s.section.volume(s.unit[unit])}</span>
      <input
        className={fieldClass}
        inputMode="decimal"
        aria-invalid={invalid}
        value={shown}
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit();
        }}
      />
      {invalid && (
        <span className={fieldErrorClass} role="alert">
          {s.section.checkValue}
        </span>
      )}
    </label>
  );
}

export function OstomySection({ values, set }: CheckInSectionProps) {
  const settings = useSettings();
  const unit = settings?.units.fluid ?? 'ml';
  const output = values.ostomyOutput;
  const change = (part: Partial<OstomyOutput>) => set({ ostomyOutput: withOutput(output, part) as OstomyOutput });
  return (
    <>
      <NumberStepper
        label={s.section.bagEmptied}
        value={output?.emptyings}
        onChange={(emptyings) => change({ emptyings })}
        min={0}
        max={DAILY_HEALTH_LIMITS.emptyingsMax}
        step={1}
      />
      <span className={labelClass}>{s.section.output}</span>
      <ToggleChips
        label={s.section.output}
        options={CONSISTENCY_OPTIONS}
        value={output?.consistency}
        onChange={(consistency) => change({ consistency })}
      />
      <VolumeField volumeMl={output?.volumeMl} unit={unit} onChange={(volumeMl) => change({ volumeMl })} />
      <GasQuestion values={values} set={set} />
    </>
  );
}

export const ostomySection: CheckInSection = {
  heading: s.section.heading,
  Component: OstomySection,
  summary: (values, context) => {
    const output = values.ostomyOutput;
    const parts: string[] = [];
    if (output?.emptyings !== undefined) parts.push(s.section.emptiedSummary(output.emptyings));
    if (output?.consistency !== undefined) parts.push(s.consistency[output.consistency]);
    if (output?.volumeMl !== undefined) {
      parts.push(`${volumeFromMl(output.volumeMl, context.fluidUnit)} ${s.unit[context.fluidUnit]}`);
    }
    if (values.gasPassed !== undefined) parts.push(dailyHealthStrings.bowel.gasSummary(values.gasPassed));
    return parts.length === 0 ? undefined : parts.join(' · ');
  },
};
