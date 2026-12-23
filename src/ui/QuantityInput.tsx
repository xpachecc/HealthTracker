import { useId, useState } from 'react';
import { chipClass, fieldErrorClass, fieldClass, labelClass, smallOptionGridClass, stepperClass } from './classes';

export interface QuantityInputProps {
  label: string;
  value: number;
  /** Stepper step for the current unit. */
  step: number;
  /** Parses typed text ("1/2", "1.5", "¾"); `null` when invalid. */
  parse(text: string): number | null;
  /** `quantity` when the text parses, else `null` with the raw text kept by the caller. */
  onChange(quantity: number | null, text: string): void;
  quickChips: { value: number; label: string }[];
  decreaseLabel: string;
  increaseLabel: string;
  quickLabel: string;
  max: number;
  error?: string;
  /** Text to show when the caller holds an invalid typed value. */
  invalidText?: string;
}

const format = (value: number) => String(Math.round(value * 100) / 100);

/** Stepper, typed amount and quick chips (UX §3.5 QuantityInput; spec 004 AC10, AC13). */
export function QuantityInput(props: QuantityInputProps) {
  const {
    label,
    value,
    step,
    parse,
    onChange,
    quickChips,
    decreaseLabel,
    increaseLabel,
    quickLabel,
    max,
    error,
    invalidText,
  } = props;
  const inputId = useId();
  const errorId = useId();
  const [text, setText] = useState(invalidText ?? format(value));
  const [shownValue, setShownValue] = useState(value);

  // Follow outside changes (stepper, quick chips) unless the field already shows that number (adjusting state while
  // rendering, as React recommends instead of an effect).
  if (value !== shownValue) {
    setShownValue(value);
    if (invalidText === undefined && parse(text) !== value) setText(format(value));
  }

  const set = (next: number) => {
    setText(format(next));
    onChange(next, format(next));
  };

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={inputId} className={labelClass}>
        {label}
      </label>
      <div className={stepperClass}>
        <button
          type="button"
          className={chipClass()}
          aria-label={decreaseLabel}
          onClick={() => set(Math.max(step, value - step))}
        >
          −
        </button>
        <input
          id={inputId}
          className={`${fieldClass} text-center`}
          inputMode="decimal"
          value={text}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          onChange={(event) => {
            setText(event.target.value);
            onChange(parse(event.target.value), event.target.value);
          }}
        />
        <button
          type="button"
          className={chipClass()}
          aria-label={increaseLabel}
          onClick={() => set(Math.min(max, value + step))}
        >
          +
        </button>
      </div>
      <div className={smallOptionGridClass} role="group" aria-label={quickLabel}>
        {quickChips.map((chip) => (
          <button
            key={chip.label}
            type="button"
            className={chipClass(chip.value === value)}
            aria-pressed={chip.value === value}
            onClick={() => set(chip.value)}
          >
            {chip.value === value && <span aria-hidden="true">✓ </span>}
            {chip.label}
          </button>
        ))}
      </div>
      {error && (
        <p id={errorId} className={fieldErrorClass}>
          {error}
        </p>
      )}
    </div>
  );
}
