import { useId, type InputHTMLAttributes } from 'react';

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
    <div className="profile-field">
      <label htmlFor={id} className="t-label">
        {label}
      </label>
      <input
        id={id}
        className="profile-input"
        type="text"
        {...inputProps}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error !== undefined}
        aria-describedby={error !== undefined ? errorId : undefined}
      />
      {error !== undefined && (
        <p id={errorId} className="profile-field__error t-meta">
          {error}
        </p>
      )}
    </div>
  );
}
