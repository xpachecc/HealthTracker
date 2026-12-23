// "How many times?" for Vomiting (spec 005 AC21): stepper 1–50, default 1.
import { REACTION_LIMITS } from '../../../domain/schemas/reaction';
import { reactionStrings as s } from '../strings';
import { chipClass, fieldGroupClass, labelClass, stepperClass } from '../../../ui/classes';

export function VomitCountStepper({ value, onChange }: { value: number; onChange(value: number): void }) {
  const set = (next: number) =>
    onChange(Math.min(REACTION_LIMITS.vomitCountMax, Math.max(REACTION_LIMITS.vomitCountMin, next)));
  return (
    <div role="group" aria-label={s.details.vomitLabel} className={fieldGroupClass}>
      <p className={labelClass}>{s.details.vomitLabel}</p>
      <div className={stepperClass}>
        <button
          type="button"
          className={chipClass()}
          aria-label={s.details.fewer}
          disabled={value <= REACTION_LIMITS.vomitCountMin}
          onClick={() => set(value - 1)}
        >
          −
        </button>
        <output aria-live="polite" className="text-numeral">
          {value}
        </output>
        <button
          type="button"
          className={chipClass()}
          aria-label={s.details.more}
          disabled={value >= REACTION_LIMITS.vomitCountMax}
          onClick={() => set(value + 1)}
        >
          +
        </button>
      </div>
    </div>
  );
}
