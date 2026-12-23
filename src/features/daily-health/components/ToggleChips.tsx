import { chipClass, wideOptionGridClass } from '../../../ui/classes';
// Single-choice chips for optional check-in questions (spec 006 AC9, AC10, AC12, AC13): tapping the selected chip
// again clears the answer (`undefined`); there is never a "Not sure" chip (D18). Selection is shown by fill, ✓ and
// bold, never colour alone.
export interface ToggleChipsProps<T extends string | number | boolean> {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T | undefined;
  onChange(value: T | undefined): void;
}

export function ToggleChips<T extends string | number | boolean>({
  label,
  options,
  value,
  onChange,
}: ToggleChipsProps<T>) {
  return (
    <div className={wideOptionGridClass} role="group" aria-label={label}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={String(option.value)}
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
