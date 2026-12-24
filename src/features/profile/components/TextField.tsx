import { useId, type InputHTMLAttributes } from 'react';
import { fieldClass, fieldErrorClass, fieldGroupClass, labelClass } from '../../../ui/classes';

export interface TextFieldProps extends Pick<InputHTMLAttributes<HTMLInputElement>, 'type' | 'inputMode' | 'maxLength' | 'autoComplete'> {
  label: string;
  value: string;
  onChange(value: string): void;
  error?: string;
}

/** Text input with a visible label and an inline message. */
export function TextField({ label, value, onChange, error, ...inputProps }: TextFieldProps) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className={fieldGroupClass}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <input
        id={id}
        className={fieldClass}
        type="text"
        {...inputProps}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error !== undefined}
        aria-describedby={error !== undefined ? errorId : undefined}
      />
      {error !== undefined && (
        <p id={errorId} className={fieldErrorClass}>
          {error}
        </p>
      )}
    </div>
  );
}
