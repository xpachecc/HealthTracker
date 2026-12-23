// Status chips (spec 004 AC33; UX §6.11): a tap saves immediately; the caller shows the snackbar with Undo.
import { TOLERANCES, type Tolerance } from '../../../domain/schemas/food';
import { foodStrings as s } from '../strings';
import { chipClass, wideOptionGridClass } from '../../../ui/classes';

export function ToleranceChips({ value, onChange }: { value: Tolerance; onChange(next: Tolerance): void }) {
  return (
    <div className={wideOptionGridClass} role="group" aria-label={s.detail.statusHeading}>
      {TOLERANCES.map((tolerance) => (
        <button
          key={tolerance}
          type="button"
          className={chipClass(tolerance === value)}
          aria-pressed={tolerance === value}
          onClick={() => {
            if (tolerance !== value) onChange(tolerance);
          }}
        >
          <span aria-hidden="true">{s.tolerance.icon[tolerance]} </span>
          {s.tolerance.chip[tolerance]}
        </button>
      ))}
    </div>
  );
}
