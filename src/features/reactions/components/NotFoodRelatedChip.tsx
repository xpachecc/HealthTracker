// "Not food-related" (spec 005 AC6, D18): an explicit link choice, mutually exclusive with meal selection. There is no
// "Not sure" option anywhere.
import { reactionStrings as s } from '../strings';
import { chipClass } from '../../../ui/classes';

export function NotFoodRelatedChip({ pressed, onToggle }: { pressed: boolean; onToggle(): void }) {
  return (
    <button type="button" className={chipClass(pressed)} aria-pressed={pressed} onClick={onToggle}>
      {pressed && <span aria-hidden="true">✓ </span>}
      {s.form.notFoodRelated}
    </button>
  );
}
