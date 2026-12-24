// Shared stage picker (spec 003 AC2, AC8; UX §6.1 `/setup/stage`, §6.10 `/progress/stage/change`): a radiogroup of the
// 7 stages (56 px rows), nothing preselected, the current stage marked and not selectable, and an inline "About"
// disclosure per row.
import { useId, useState } from 'react';
import { DIET_STAGES, type StageCode } from '../../../domain/reference/diet-stages';
import { dietStageStrings as s } from '../strings';
import { StageAbout } from './StageAbout';
import { stageShortLabel } from './stage-labels';
import { buttonClass, listCardClass, metaClass } from '../../../ui/classes';
import { Icon } from '../../../ui/Icon';

export interface StagePickerProps {
  /** Selected stage code (`npo` … `regular`), if any. */
  value: string | undefined;
  onChange(code: string): void;
  /** The current stage, marked "current" and not selectable (stage change screen). */
  currentCode?: string;
}

function StageRow({
  code,
  name,
  checked,
  isCurrent,
  onSelect,
}: {
  code: StageCode;
  name: string;
  checked: boolean;
  isCurrent: boolean;
  onSelect(): void;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const label = stageShortLabel(code);
  return (
    <div className="border-b border-border ps-4 pe-1 last:border-b-0">
      <div className="flex min-h-action flex-wrap items-center justify-between gap-x-2">
        <label className="flex min-h-action flex-1 cursor-pointer items-center gap-3">
          <input type="radio" name={name} value={code} checked={checked} disabled={isCurrent} onChange={onSelect} />
          <span>
            {label}
            {isCurrent && ' '}
            {isCurrent && <span className={metaClass}>{s.picker.current}</span>}
          </span>
        </label>
        <button
          type="button"
          className={`${buttonClass('text')} ms-auto`}
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={s.picker.aboutLabel(label)}
          onClick={() => setOpen(!open)}
        >
          {s.picker.about} <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} />
        </button>
      </div>
      <div id={panelId} hidden={!open} className="pe-3 pb-3">
        {open && <StageAbout code={code} />}
      </div>
    </div>
  );
}

export function StagePicker({ value, onChange, currentCode }: StagePickerProps) {
  const name = useId();
  return (
    <fieldset className={`${listCardClass} min-w-0`} role="radiogroup" aria-label={s.picker.label}>
      <legend className="sr-only">{s.picker.label}</legend>
      {DIET_STAGES.map(({ code }) => (
        <StageRow
          key={code}
          code={code}
          name={name}
          checked={value === code}
          isCurrent={currentCode === code}
          onSelect={() => onChange(code)}
        />
      ))}
    </fieldset>
  );
}
