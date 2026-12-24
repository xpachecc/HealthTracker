// "Where?" (spec 005 AC20): shown automatically for Belly pain, Incision pain and Bleeding; single select; "Stoma" only
// with the ostomy module (a stored Stoma value still shows when the module is off, B9).
import { PAIN_LOCATIONS, type PainLocation } from '../../../domain/reference/symptoms';
import { reactionStrings as s } from '../strings';
import { chipClass, fieldGroupClass, labelClass, wideOptionGridClass } from '../../../ui/classes';

export function PainLocationChips({
  value,
  ostomyEnabled,
  onChange,
}: {
  value: PainLocation | undefined;
  ostomyEnabled: boolean;
  onChange(value: PainLocation | undefined): void;
}) {
  const options = PAIN_LOCATIONS.filter((location) => !location.ostomyOnly || ostomyEnabled || value === location.code);
  return (
    <div role="radiogroup" aria-label={s.details.whereLabel} className={fieldGroupClass}>
      <p className={labelClass}>{s.details.whereLabel}</p>
      <div className={wideOptionGridClass}>
        {options.map(({ code }) => (
          <button
            key={code}
            type="button"
            role="radio"
            aria-checked={value === code}
            className={chipClass(value === code)}
            onClick={() => onChange(value === code ? undefined : code)}
          >
            {value === code && <span aria-hidden="true">✓ </span>}
            {s.painLocation[code]}
          </button>
        ))}
      </div>
    </div>
  );
}
