// Body section (spec 006 AC16, AC17, B7): weight (decimal, kg | lb, default `settings.units.weight`, `meta` "last: 68.2
// kg" from the most recent earlier check-in — never prefilled) and temperature (0.1, °C | °F, default
// `settings.units.temperature`). Values outside 20–300 kg / 34–43 °C equivalents, or with more than one decimal, show
// "Check the value" and are not saved. Stored with the unit as entered; weight is shown neutrally (no targets).
import { useLiveQuery } from 'dexie-react-hooks';
import { useId, useState } from 'react';
import { useServices } from '../../../app/providers';
import { isTemperatureInRange, isWeightInRange } from '../../../domain/daily-health/field-rules';
import type { TemperatureUnit, WeightUnit } from '../../../domain/reference/units';
import type { LocalDateString } from '../../../domain/schemas/common';
import { TemperatureSchema, WeightSchema } from '../../../domain/schemas/daily-health';
import { SegmentedControl } from '../../../ui/SegmentedControl';
import { useSettings } from '../../settings';
import type { CheckInSection, CheckInSectionProps } from '../components/check-in-section';
import { dailyHealthStrings as s } from '../strings';
import { fieldClass, fieldErrorClass, fieldGroupClass, labelClass, metaClass } from '../../../ui/classes';

interface MeasureFieldProps<U extends string> {
  label: string;
  unitLabel: string;
  units: readonly U[];
  value: { value: number; unit: U } | undefined;
  defaultUnit: U;
  /** Full check (range + one decimal) for a candidate value. */
  isValid(candidate: { value: number; unit: U }): boolean;
  onChange(next: { value: number; unit: U } | undefined): void;
  hint?: string;
}

function MeasureField<U extends string>(props: MeasureFieldProps<U>) {
  const { label, unitLabel, units, value, defaultUnit, isValid, onChange, hint } = props;
  const inputId = useId();
  const hintId = useId();
  const [text, setText] = useState<string | undefined>(undefined);
  const [unit, setUnit] = useState<U>(value?.unit ?? defaultUnit);
  const [invalid, setInvalid] = useState(false);
  const shown = text ?? (value === undefined ? '' : String(value.value));

  const commit = (raw: string, nextUnit: U) => {
    const trimmed = raw.trim().replace(',', '.');
    if (trimmed === '') {
      setText(undefined);
      setInvalid(false);
      onChange(undefined);
      return;
    }
    const candidate = { value: Number(trimmed), unit: nextUnit };
    if (Number.isFinite(candidate.value) && isValid(candidate)) {
      setText(undefined);
      setInvalid(false);
      onChange(candidate);
    } else {
      setText(trimmed);
      setInvalid(true);
    }
  };

  return (
    <div className={fieldGroupClass}>
      <label className={labelClass} htmlFor={inputId}>
        {label}
      </label>
      <div className="flex flex-wrap items-center gap-2 [&>*]:min-w-0 [&>*]:flex-[1_1_8.5rem]">
        <input
          id={inputId}
          className={fieldClass}
          inputMode="decimal"
          aria-invalid={invalid}
          aria-describedby={hint === undefined ? undefined : hintId}
          value={shown}
          onChange={(event) => setText(event.target.value)}
          onBlur={() => text !== undefined && commit(text, unit)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && text !== undefined) commit(text, unit);
          }}
        />
        <SegmentedControl
          label={unitLabel}
          options={units.map((u) => ({ value: u, label: s.body.units[u as keyof typeof s.body.units] }))}
          value={unit}
          onChange={(next) => {
            setUnit(next);
            // A unit change re-reads the entered number in the new unit.
            if (shown !== '') commit(shown, next);
          }}
        />
      </div>
      {hint !== undefined && (
        <p id={hintId} className={metaClass}>
          {hint}
        </p>
      )}
      {invalid && (
        <p className={fieldErrorClass} role="alert">
          {s.checkValue}
        </p>
      )}
    </div>
  );
}

/** The most recent earlier check-in weight, for the "last: …" hint. */
function useLastWeight(date: LocalDateString) {
  const { repos } = useServices();
  return useLiveQuery(async () => {
    const [year, month, day] = date.split('-').map(Number) as [number, number, number];
    const before = new Date(Date.UTC(year, month - 1, day - 1)).toISOString().slice(0, 10);
    const rows = await repos.dailyHealth.listBetween('0001-01-01', before);
    return [...rows].reverse().find((row) => row.weight !== undefined)?.weight ?? null;
  }, [repos, date]);
}

const WEIGHT_UNITS: readonly WeightUnit[] = ['kg', 'lb'];
const TEMPERATURE_UNITS: readonly TemperatureUnit[] = ['c', 'f'];

export function BodySection({ date, values, set }: CheckInSectionProps) {
  const settings = useSettings();
  const last = useLastWeight(date);
  if (settings === undefined) return null;
  return (
    <>
      <MeasureField
        label={s.body.weight}
        unitLabel={s.body.weightUnit}
        units={WEIGHT_UNITS}
        value={values.weight}
        defaultUnit={settings.units.weight}
        isValid={(candidate) => isWeightInRange(candidate) && WeightSchema.safeParse(candidate).success}
        onChange={(weight) => set({ weight })}
        hint={last ? s.body.last(`${last.value} ${s.body.units[last.unit]}`) : undefined}
      />
      <MeasureField
        label={s.body.temperature}
        unitLabel={s.body.temperatureUnit}
        units={TEMPERATURE_UNITS}
        value={values.temperature}
        defaultUnit={settings.units.temperature}
        isValid={(candidate) => isTemperatureInRange(candidate) && TemperatureSchema.safeParse(candidate).success}
        onChange={(temperature) => set({ temperature })}
      />
    </>
  );
}

export const bodySection: CheckInSection = {
  heading: s.body.heading,
  Component: BodySection,
  summary: (values) => {
    const parts: string[] = [];
    if (values.weight) parts.push(`${values.weight.value} ${s.body.units[values.weight.unit]}`);
    if (values.temperature) parts.push(`${values.temperature.value} ${s.body.units[values.temperature.unit]}`);
    return parts.length === 0 ? undefined : parts.join(' · ');
  },
};
