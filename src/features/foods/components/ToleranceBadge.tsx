import type { Tolerance } from '../../../domain/schemas/food';
import { foodStrings as s } from '../strings';

/** Icon + word, never colour alone (UX §2). */
export function ToleranceBadge({ tolerance }: { tolerance: Tolerance }) {
  return (
    <span className={`food-status food-status--${tolerance}`}>
      <span aria-hidden="true">{s.tolerance.icon[tolerance]} </span>
      {s.tolerance.label[tolerance]}
    </span>
  );
}
