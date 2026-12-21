// Shared stage picker (spec 003 AC2, AC8; UX §6.1 `/setup/stage`, §6.10 `/progress/stage/change`): a radiogroup of the
// 7 stages (56 px rows), nothing preselected, the current stage marked and not selectable, and an inline "About"
// disclosure per row.
import { useId, useState } from 'react';
import { DIET_STAGES, type StageCode } from '../../../domain/reference/diet-stages';
import { dietStageStrings as s } from '../strings';
import { StageAbout } from './StageAbout';
import { stageShortLabel } from './stage-labels';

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
    <div className="stage-picker__item">
      <div className="stage-picker__row">
        <label className="stage-picker__choice">
          <input type="radio" name={name} value={code} checked={checked} disabled={isCurrent} onChange={onSelect} />
          <span>
            {label}
            {isCurrent && ' '}
            {isCurrent && <span className="t-meta">{s.picker.current}</span>}
          </span>
        </label>
        <button
          type="button"
          className="ui-button ui-button--text"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={s.picker.aboutLabel(label)}
          onClick={() => setOpen(!open)}
        >
          {s.picker.about} <span aria-hidden="true">{open ? '▴' : '▾'}</span>
        </button>
      </div>
      <div id={panelId} hidden={!open} className="stage-picker__about">
        {open && <StageAbout code={code} />}
      </div>
    </div>
  );
}

export function StagePicker({ value, onChange, currentCode }: StagePickerProps) {
  const name = useId();
  return (
    <fieldset className="stage-picker" role="radiogroup" aria-label={s.picker.label}>
      <legend className="ui-visually-hidden">{s.picker.label}</legend>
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
