import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useServices } from '../../../app/providers';
import type { ProfilePatch } from '../../../application/services/profile-service';
import type { PatientProfile } from '../../../domain/schemas/patient-profile';
import { SaveErrorBanner } from '../../../ui/SaveErrorBanner';
import { useDraft, useToday, type UseDraftResult } from '../../_shared';
import { OstomyFields, ostomyErrors, ostomyPatch, ostomyValuesFrom, profileStrings, useProfile, type OstomyValues } from '../../profile';
import { SETUP_STEP_PATHS } from '../routes';
import { onlyChangedFields } from './only-changed-fields';
import { SetupLayout } from './SetupLayout';
import { Icon } from '../../../ui/Icon';
import { noteClass } from '../../../ui/classes';

export const SETUP_OSTOMY_DRAFT = 'setup-ostomy';

/** `/setup/ostomy` — step 2 (spec 002 AC8–AC10). */
export function SetupOstomy() {
  const profile = useProfile();
  const draft = useDraft<OstomyValues>(SETUP_OSTOMY_DRAFT);
  if (profile === undefined || !draft.loaded) return null;
  return <OstomyStep initial={draft.draft ?? ostomyValuesFrom(profile)} profile={profile} draft={draft} />;
}

function OstomyStep({ initial, profile, draft }: { initial: OstomyValues; profile: PatientProfile | null; draft: UseDraftResult<OstomyValues> }) {
  const navigate = useNavigate();
  const { services } = useServices();
  const today = useToday();
  const [values, setValues] = useState(initial);
  const [attempted, setAttempted] = useState(false);
  const [failures, setFailures] = useState(0);
  const errors = attempted ? ostomyErrors(values, profile?.surgeryDate, today) : {};

  const change = (next: OstomyValues) => {
    setValues(next);
    draft.save(next);
  };

  const save = async (patch: ProfilePatch) => {
    try {
      await services.profile.saveSetupStep('ostomy', patch);
      await draft.discard();
      navigate(SETUP_STEP_PATHS[2]);
    } catch {
      setFailures((n) => n + 1);
    }
  };

  const onNext = () => {
    setAttempted(true);
    if (Object.keys(ostomyErrors(values, profile?.surgeryDate, today)).length > 0) return;
    void save(onlyChangedFields(ostomyPatch(values), profile));
  };

  return (
    <SetupLayout step={2} heading={profileStrings.ostomy.heading} onNext={onNext} onSkip={() => void save({})}>
      <SaveErrorBanner failures={failures} />
      <OstomyFields values={values} onChange={change} errors={errors} />
      <p className={`${noteClass} flex gap-2.5`}>
        <span className="mt-0.5 flex-none">
          <Icon name="info" size={20} />
        </span>
        <span>{profileStrings.ostomy.info}</span>
      </p>
    </SetupLayout>
  );
}
