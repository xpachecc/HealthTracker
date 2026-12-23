import { forwardRef, useId, type ForwardedRef, type ReactElement, type Ref } from 'react';
import { chipClass, optionGridClass, fieldClass, fieldErrorClass, labelClass } from './classes';

export interface PrepOption<V extends string> {
  value: V;
  label: string;
}

export interface PrepPickerProps<V extends string> {
  label: string;
  options: PrepOption<V>[];
  value: V | undefined;
  onChange(value: V): void;
  /** Shown under the chips, linked with `aria-describedby`. */
  error?: string;
  /** "Other" text field: shown when `value === otherValue`. */
  otherValue?: V;
  otherLabel: string;
  otherText: string;
  onOtherText(text: string): void;
  otherMaxLength: number;
}

/**
 * Single-select preparation chips (UX §3.5; spec 004 AC10–AC12). The ref is the first chip, so a refused Save can move
 * focus to this item's preparation chips. "Other" reveals a short text field.
 */
export const PrepPicker = forwardRef(function PrepPicker<V extends string>(
  {
    label,
    options,
    value,
    onChange,
    error,
    otherValue,
    otherLabel,
    otherText,
    onOtherText,
    otherMaxLength,
  }: PrepPickerProps<V>,
  firstChipRef: ForwardedRef<HTMLButtonElement>,
) {
  const errorId = useId();
  const otherId = useId();
  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label={label} aria-describedby={error ? errorId : undefined} className={optionGridClass}>
        {options.map((option, index) => (
          <button
            key={option.value}
            ref={index === 0 ? firstChipRef : undefined}
            type="button"
            className={chipClass(option.value === value)}
            aria-pressed={option.value === value}
            onClick={() => onChange(option.value)}
          >
            {option.value === value && <span aria-hidden="true">✓ </span>}
            {option.label}
          </button>
        ))}
      </div>
      {otherValue !== undefined && value === otherValue && (
        <div className="flex flex-col gap-2">
          <label htmlFor={otherId} className={labelClass}>
            {otherLabel}
          </label>
          <input
            id={otherId}
            className={fieldClass}
            value={otherText}
            maxLength={otherMaxLength}
            onChange={(event) => onOtherText(event.target.value)}
          />
        </div>
      )}
      {error && (
        <p id={errorId} className={fieldErrorClass}>
          {error}
        </p>
      )}
    </div>
  );
}) as <V extends string>(props: PrepPickerProps<V> & { ref?: Ref<HTMLButtonElement> }) => ReactElement;
