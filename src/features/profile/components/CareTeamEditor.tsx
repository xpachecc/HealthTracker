import { useState } from 'react';
import { profileStrings } from '../strings';
import { CareTeamMemberForm, EMPTY_MEMBER, memberErrors, type MemberValues } from './CareTeamMemberForm';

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
    <div className="profile-form">
      <CareTeamMemberForm values={values} onChange={setValues} errors={attempted ? memberErrors(values) : {}} />
      <div className="ui-sticky-save__actions">
        <button type="button" className="ui-button ui-button--text" onClick={onCancel}>
          {s.cancel}
        </button>
        <button type="button" className="ui-button ui-button--primary" onClick={save}>
          {s.save}
        </button>
      </div>
    </div>
  );
}
