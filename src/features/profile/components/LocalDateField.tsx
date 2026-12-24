import { useEffect, useId, useRef } from 'react';
import { fieldClass, fieldErrorClass, fieldGroupClass, labelClass } from '../../../ui/classes';

export interface LocalDateFieldProps {
  label: string;
  /** `YYYY-MM-DD` or '' when empty. */
  value: string;
  onChange(value: string): void;
  max?: string;
  /** Inline, calm message shown under the field. */
  error?: string;
  /** Move focus here once mounted (after the screen heading takes focus), e.g. when opened from a Today card. */
  focusOnMount?: boolean;
}

/** Native date picker for a LocalDate (date-only, never converted through UTC — ADR-0008), with a visible label. */
export function LocalDateField({ label, value, onChange, max, error, focusOnMount = false }: LocalDateFieldProps) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!focusOnMount) return;
    const timer = setTimeout(() => inputRef.current?.focus());
    return () => clearTimeout(timer);
  }, [focusOnMount]);
  const errorId = `${id}-error`;
  return (
    <div className={fieldGroupClass}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <input
        id={id}
        ref={inputRef}
        type="date"
        className={fieldClass}
        value={value}
        max={max}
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
