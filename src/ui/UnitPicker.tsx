import { useState } from 'react';
import { Sheet } from './Sheet';
import { chipClass, chipRowClass, labelClass } from './classes';
import { Icon } from './Icon';

export interface UnitOption<U extends string> {
  value: U;
  /** Short label on the chip ("fl oz"). */
  label: string;
  /** Full word for screen readers ("fluid ounces"). */
  spoken: string;
}

export interface UnitPickerProps<U extends string> {
  label: string;
  /** The 4 chips (most used). */
  chips: UnitOption<U>[];
  /** All units for the More sheet, in groups. */
  groups: { title: string; units: UnitOption<U>[] }[];
  value: U;
  onChange(value: U): void;
  moreLabel: string;
  closeLabel: string;
}

/** Four unit chips plus "More ▾" → sheet with every unit grouped (UX §3.5; spec 004 AC10, §B4). */
export function UnitPicker<U extends string>({
  label,
  chips,
  groups,
  value,
  onChange,
  moreLabel,
  closeLabel,
}: UnitPickerProps<U>) {
  const [open, setOpen] = useState(false);
  const chip = (unit: UnitOption<U>, after?: () => void) => (
    <button
      key={unit.value}
      type="button"
      className={chipClass(unit.value === value)}
      aria-pressed={unit.value === value}
      // The name keeps the visible abbreviation and adds the full word ("fl oz, fluid ounces"; WCAG 2.5.3).
      aria-label={unit.spoken === unit.label ? undefined : `${unit.label}, ${unit.spoken}`}
      onClick={() => {
        onChange(unit.value);
        after?.();
      }}
    >
      {unit.value === value && <span aria-hidden="true">✓ </span>}
      {unit.label}
    </button>
  );
  return (
    <div className="ui-unit">
      <div className={chipRowClass} role="group" aria-label={label}>
        {chips.map((unit) => chip(unit))}
        <button type="button" className={chipClass()} aria-haspopup="dialog" onClick={() => setOpen(true)}>
          {moreLabel} <Icon name="chevron-down" size={18} />
        </button>
      </div>
      <Sheet open={open} title={label} closeLabel={closeLabel} onClose={() => setOpen(false)}>
        {groups.map((group) => (
          <section key={group.title} aria-label={group.title} className="mb-5 last:mb-0">
            <h3 className={`${labelClass} mb-2`}>{group.title}</h3>
            <div className={chipRowClass}>{group.units.map((unit) => chip(unit, () => setOpen(false)))}</div>
          </section>
        ))}
      </Sheet>
    </div>
  );
}
