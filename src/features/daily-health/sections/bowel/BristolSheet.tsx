// Stool type picker (spec 006 AC11, B4; UX §6.7): a sheet listing Bristol types 1–7 with plain descriptions. No "Not
// sure" option — the question is optional and can be left unanswered (D18); Clear removes an answer.
import { BRISTOL_TYPES, type BristolType } from '../../../../domain/reference/bristol';
import { Sheet } from '../../../../ui/Sheet';
import { uiStrings } from '../../../../ui/strings';
import { dailyHealthStrings as s } from '../../strings';
import { buttonClass, chipClass } from '../../../../ui/classes';

export interface BristolSheetProps {
  open: boolean;
  value: number | undefined;
  onChange(value: BristolType | undefined): void;
  onClose(): void;
}

export function BristolSheet({ open, value, onChange, onClose }: BristolSheetProps) {
  const choose = (next: BristolType | undefined) => {
    onChange(next);
    onClose();
  };
  return (
    <Sheet open={open} title={s.bowel.stoolType} closeLabel={s.bowel.close} onClose={onClose}>
      <div role="radiogroup" aria-label={s.bowel.stoolType} className="flex flex-col gap-2">
        {BRISTOL_TYPES.map((type) => {
          const checked = value === type;
          return (
            <button
              key={type}
              type="button"
              role="radio"
              aria-checked={checked}
              className={chipClass(checked)}
              onClick={() => choose(type)}
            >
              {checked && <span aria-hidden="true">✓ </span>}
              {s.bowel.typeOption(type, s.bristol[type])}
            </button>
          );
        })}
      </div>
      {value !== undefined && (
        <button type="button" className={buttonClass('text')} onClick={() => choose(undefined)}>
          {uiStrings.clear}
        </button>
      )}
    </Sheet>
  );
}
