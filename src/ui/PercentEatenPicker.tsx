import { chipClass, smallOptionGridClass } from './classes';

export interface PercentEatenPickerProps {
  label: string;
  options: { value: number; label: string }[];
  /** Absent = not recorded. */
  value: number | undefined;
  onChange(value: number | undefined): void;
}

/** ¼ · ½ · ¾ · All; tapping the selected chip clears it (none = not recorded) (UX §3.5; spec 004 AC10). */
export function PercentEatenPicker({ label, options, value, onChange }: PercentEatenPickerProps) {
  return (
    <div className={smallOptionGridClass} role="group" aria-label={label}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            className={chipClass(selected)}
            aria-pressed={selected}
            onClick={() => onChange(selected ? undefined : option.value)}
          >
            {selected && <span aria-hidden="true">✓ </span>}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
