// Fluids override editor (spec 006 AC19, B6): a total entered in the user's fluid unit, stored as integer ml (0–10,000);
// outside that range it shows "Check the value" and nothing is saved.
import { useId, useState } from 'react';
import { volumeFromMl, volumeToMl } from '../../../domain/daily-health/field-rules';
import type { FluidDisplayUnit } from '../../../domain/reference/units';
import { DAILY_HEALTH_LIMITS } from '../../../domain/schemas/daily-health';
import { dailyHealthStrings as s } from '../strings';
import { buttonClass, chipRowClass, fieldClass, fieldErrorClass, fieldGroupClass, labelClass } from '../../../ui/classes';

export interface FluidOverrideProps {
  unit: FluidDisplayUnit;
  /** Starting value in ml (the current effective total). */
  initialMl: number;
  onSave(ml: number): void;
  onCancel(): void;
}

export function FluidOverride({ unit, initialMl, onSave, onCancel }: FluidOverrideProps) {
  const inputId = useId();
  const [text, setText] = useState(String(volumeFromMl(Math.round(initialMl), unit)));
  const [invalid, setInvalid] = useState(false);
  const save = () => {
    const value = Number(text.trim().replace(',', '.'));
    const ml = Number.isFinite(value) && text.trim() !== '' ? volumeToMl(value, unit) : Number.NaN;
    if (Number.isInteger(ml) && ml >= 0 && ml <= DAILY_HEALTH_LIMITS.fluidMlOverrideMax) {
      setInvalid(false);
      onSave(ml);
    } else {
      setInvalid(true);
    }
  };
  return (
    <div className={fieldGroupClass}>
      <label className={labelClass} htmlFor={inputId}>
        {s.fluids.overrideLabel(s.fluids.units[unit])}
      </label>
      <input
        id={inputId}
        className={fieldClass}
        inputMode="decimal"
        aria-invalid={invalid}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') save();
        }}
      />
      {invalid && (
        <p className={fieldErrorClass} role="alert">
          {s.checkValue}
        </p>
      )}
      <div className={chipRowClass}>
        <button type="button" className={buttonClass('primary')} onClick={save}>
          {s.fluids.save}
        </button>
        <button type="button" className={buttonClass('text')} onClick={onCancel}>
          {s.fluids.cancel}
        </button>
      </div>
    </div>
  );
}
