// Optional number stepper for check-in counts and hours (spec 006 AC8, AC10, AC13): unset by default (never
// prefilled), − / + move by `step` within [min, max] (from unset: − gives `min`, + gives `min + step`), and Clear
// returns to unset. With `typed`, the value is also an input that accepts typed values, saved only when valid.
import { useId, useState } from 'react';
import { uiStrings } from '../../../ui/strings';
import { dailyHealthStrings as s } from '../strings';
import {
  buttonClass,
  chipClass,
  fieldErrorClass,
  fieldGroupClass,
  inlineFieldClass,
  labelClass,
  stepperClass,
} from '../../../ui/classes';

export interface NumberStepperProps {
  label: string;
  value: number | undefined;
  onChange(value: number | undefined): void;
  min: number;
  max: number;
  step: number;
  /** Unit text after the value, e.g. "h". */
  unit?: string;
  /** Accept typed values (decimal input); `isValid` decides what is saved. */
  typed?: { isValid(value: number): boolean };
}

const round = (value: number) => Math.round(value * 100) / 100;

export function NumberStepper({ label, value, onChange, min, max, step, unit, typed }: NumberStepperProps) {
  const labelId = useId();
  const errorId = useId();
  const [text, setText] = useState<string | undefined>(undefined);
  const [invalid, setInvalid] = useState(false);
  const shown = text ?? (value === undefined ? '' : String(value));

  const stepBy = (direction: 1 | -1) => {
    setText(undefined);
    setInvalid(false);
    if (value === undefined) onChange(direction === -1 ? min : round(min + step));
    else onChange(round(Math.min(max, Math.max(min, value + direction * step))));
  };
  const commit = () => {
    if (text === undefined) return;
    const trimmed = text.trim().replace(',', '.');
    if (trimmed === '') {
      setText(undefined);
      setInvalid(false);
      onChange(undefined);
      return;
    }
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed) && typed?.isValid(parsed) === true) {
      setText(undefined);
      setInvalid(false);
      onChange(parsed);
    } else {
      setInvalid(true);
    }
  };

  return (
    <div className={fieldGroupClass} role="group" aria-labelledby={labelId}>
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-2">
        <span id={labelId} className={labelClass}>
          {label}
        </span>
        {value !== undefined && (
          <button
            type="button"
            className={`${buttonClass('text')} -my-2 me-[-13px]`}
            onClick={() => {
              setText(undefined);
              setInvalid(false);
              onChange(undefined);
            }}
          >
            {uiStrings.clear}
          </button>
        )}
      </div>
      <div className={stepperClass}>
        <button
          type="button"
          className={chipClass()}
          aria-label={s.stepper.less(label)}
          disabled={value !== undefined && value <= min}
          onClick={() => stepBy(-1)}
        >
          −
        </button>
        <span className="flex min-w-0 items-center justify-center gap-2">
          {typed ? (
            <input
              className={`${inlineFieldClass} w-full text-center`}
              inputMode="decimal"
              aria-labelledby={labelId}
              aria-invalid={invalid}
              aria-describedby={invalid ? errorId : undefined}
              value={shown}
              onChange={(event) => setText(event.target.value)}
              onBlur={commit}
              onKeyDown={(event) => {
                if (event.key === 'Enter') commit();
              }}
            />
          ) : (
            <output
              aria-live="polite"
              className="text-numeral"
              aria-label={value === undefined ? s.stepper.unset : undefined}
            >
              {value === undefined ? '–' : value}
            </output>
          )}
          {unit !== undefined && <span aria-hidden="true">{unit}</span>}
        </span>
        <button
          type="button"
          className={chipClass()}
          aria-label={s.stepper.more(label)}
          disabled={value !== undefined && value >= max}
          onClick={() => stepBy(1)}
        >
          +
        </button>
      </div>
      {invalid && (
        <p id={errorId} className={fieldErrorClass} role="alert">
          {s.checkValue}
        </p>
      )}
    </div>
  );
}
