import { useState } from 'react';
import { profileStrings } from '../strings';
import { CareTeamMemberForm, EMPTY_MEMBER, memberErrors, type MemberValues } from './CareTeamMemberForm';
import { actionsClass, buttonClass } from '../../../ui/classes';

const s = profileStrings.careTeam;

/** Inline add/edit form for one person with Save / Cancel (AC14). Calls `onSave` only with valid values. */
export function CareTeamEditor({ initial = EMPTY_MEMBER, onSave, onCancel }: { initial?: MemberValues; onSave(values: MemberValues): void; onCancel(): void }) {
  const [values, setValues] = useState(initial);
  const [attempted, setAttempted] = useState(false);
  const save = () => {
    setAttempted(true);
    if (Object.keys(memberErrors(values)).length === 0) onSave(values);
  };
  return (
    <div className="flex flex-col gap-4 [&>.ui-sticky-save]:-mx-(--gutter)">
      <CareTeamMemberForm values={values} onChange={setValues} errors={attempted ? memberErrors(values) : {}} />
      <div className={actionsClass}>
        <button type="button" className={buttonClass('text')} onClick={onCancel}>
          {s.cancel}
        </button>
        <button type="button" className={buttonClass('primary')} onClick={save}>
          {s.save}
        </button>
      </div>
    </div>
  );
}
