import { forwardRef, useId, type ForwardedRef, type ReactElement, type Ref } from 'react';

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
    <div className="ui-prep">
      <div role="group" aria-label={label} aria-describedby={error ? errorId : undefined} className="ui-chip-row">
        {options.map((option, index) => (
          <button
            key={option.value}
            ref={index === 0 ? firstChipRef : undefined}
            type="button"
            className={`ui-chip${option.value === value ? ' ui-chip--selected' : ''}`}
            aria-pressed={option.value === value}
            onClick={() => onChange(option.value)}
          >
            {option.value === value && <span aria-hidden="true">✓ </span>}
            {option.label}
          </button>
        ))}
      </div>
      {otherValue !== undefined && value === otherValue && (
        <div className="ui-prep__other">
          <label htmlFor={otherId} className="t-label">
            {otherLabel}
          </label>
          <input
            id={otherId}
            className="profile-input"
            value={otherText}
            maxLength={otherMaxLength}
            onChange={(event) => onOtherText(event.target.value)}
          />
        </div>
      )}
      {error && (
        <p id={errorId} className="ui-field-error">
          {error}
        </p>
      )}
    </div>
  );
}) as <V extends string>(props: PrepPickerProps<V> & { ref?: Ref<HTMLButtonElement> }) => ReactElement;
