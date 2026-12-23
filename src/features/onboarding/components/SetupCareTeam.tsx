import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useServices } from '../../../app/providers';
import { PROFILE_LIMITS, type CareTeamMember } from '../../../domain/schemas/patient-profile';
import { SaveErrorBanner } from '../../../ui/SaveErrorBanner';
import { useDraft, type UseDraftResult } from '../../_shared';
import {
  CareTeamMemberForm,
  EMPTY_MEMBER,
  isMemberEmpty,
  memberErrors,
  memberFields,
  profileStrings,
  roleLabel,
  useProfile,
  type MemberValues,
} from '../../profile';
import { SETUP_DONE_PATH } from '../routes';
import { SetupLayout } from './SetupLayout';
import { buttonClass, cardClass, labelClass, listClass, metaClass } from '../../../ui/classes';

export const SETUP_CARE_TEAM_DRAFT = 'setup-care-team';
const s = profileStrings.careTeam;

/** `/setup/care-team` — step 5 (spec 002 AC14, AC15, AC18, AC21). */
export function SetupCareTeam() {
  const profile = useProfile();
  const draft = useDraft<MemberValues>(SETUP_CARE_TEAM_DRAFT);
  if (profile === undefined || !draft.loaded) return null;
  return <CareTeamStep team={profile?.careTeam ?? []} initial={draft.draft ?? EMPTY_MEMBER} draft={draft} />;
}

function CareTeamStep({ team, initial, draft }: { team: CareTeamMember[]; initial: MemberValues; draft: UseDraftResult<MemberValues> }) {
  const navigate = useNavigate();
  const { services, storagePersist } = useServices();
  const [values, setValues] = useState(initial);
  const [attempted, setAttempted] = useState(false);
  const [failures, setFailures] = useState(0);
  const full = team.length >= PROFILE_LIMITS.careTeam;
  const errors = attempted && !isMemberEmpty(values) ? memberErrors(values) : {};

  const change = (next: MemberValues) => {
    setValues(next);
    draft.save(next);
  };

  /** Saves the filled-in person; false when the form is invalid (errors then show inline). */
  const addFilledMember = async (): Promise<boolean> => {
    setAttempted(true);
    if (Object.keys(memberErrors(values)).length > 0) return false;
    await services.profile.addCareMember(memberFields(values));
    setValues(EMPTY_MEMBER);
    setAttempted(false);
    await draft.discard();
    return true;
  };

  const run = async (action: () => Promise<void>) => {
    try {
      await action();
    } catch {
      setFailures((n) => n + 1);
    }
  };

  const complete = async (saveForm: boolean) => {
    if (saveForm && !full && !isMemberEmpty(values) && !(await addFilledMember())) return;
    await services.profile.completeOnboarding();
    await draft.discard();
    // Asked once, after onboarding (spec 001 AC31); a refusal or error never blocks setup.
    void storagePersist.request().catch(() => undefined);
    navigate(SETUP_DONE_PATH);
  };

  return (
    <SetupLayout
      step={5}
      heading={s.heading}
      intro={s.intro}
      onNext={() => void run(() => complete(true))}
      onSkip={() => void run(() => complete(false))}
    >
      <SaveErrorBanner failures={failures} />
      {team.length > 0 && (
        <ul className={listClass} aria-label={s.heading}>
          {team.map((member) => (
            <li key={member.id} className={`${cardClass} flex flex-col gap-1 select-text`}>
              <span className={labelClass}>{member.name}</span>
              <span className={metaClass}>{roleLabel(member.role)}</span>
              <span>{member.phone}</span>
            </li>
          ))}
        </ul>
      )}
      {!full && <CareTeamMemberForm values={values} onChange={change} errors={errors} />}
      <button
        type="button"
        className={buttonClass('secondary')}
        disabled={full}
        aria-describedby={full ? 'care-team-max' : undefined}
        onClick={() => void run(async () => void (await addFilledMember()))}
      >
        {s.addAnother}
      </button>
      {full && (
        <p id="care-team-max" className={metaClass}>
          {s.max}
        </p>
      )}
    </SetupLayout>
  );
}
