import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useServices } from '../../../app/providers';
import type { ProfilePatch } from '../../../application/services/profile-service';
import type { PatientProfile } from '../../../domain/schemas/patient-profile';
import { SaveErrorBanner } from '../../../ui/SaveErrorBanner';
import { useDraft, useToday, type UseDraftResult } from '../../_shared';
import {
  profileStrings,
  SurgeryFields,
  surgeryErrors,
  surgeryPatch,
  surgeryValuesFrom,
  useProfile,
  type SurgeryValues,
} from '../../profile';
import { SETUP_STEP_PATHS } from '../routes';
import { onlyChangedFields } from './only-changed-fields';
import { SetupLayout } from './SetupLayout';

export const SETUP_SURGERY_DRAFT = 'setup-surgery';

/** `/setup/surgery` — step 1 (spec 002 AC3–AC7). */
export function SetupSurgery() {
  const profile = useProfile();
  const draft = useDraft<SurgeryValues>(SETUP_SURGERY_DRAFT);
  if (profile === undefined || !draft.loaded) return null;
  return <SurgeryStep initial={draft.draft ?? surgeryValuesFrom(profile)} profile={profile} draft={draft} />;
}

function SurgeryStep({ initial, profile, draft }: { initial: SurgeryValues; profile: PatientProfile | null; draft: UseDraftResult<SurgeryValues> }) {
  const navigate = useNavigate();
  const { services } = useServices();
  const today = useToday();
  const [values, setValues] = useState(initial);
  const [attempted, setAttempted] = useState(false);
  const [failures, setFailures] = useState(0);
  const errors = attempted ? surgeryErrors(values, today) : {};

  const change = (next: SurgeryValues) => {
    setValues(next);
    draft.save(next);
  };

  const save = async (patch: ProfilePatch) => {
    try {
      await services.profile.saveSetupStep('surgery', patch);
      await draft.discard();
      navigate(SETUP_STEP_PATHS[1]);
    } catch {
      setFailures((n) => n + 1);
    }
  };

  const onNext = () => {
    setAttempted(true);
    if (Object.keys(surgeryErrors(values, today)).length > 0) return;
    void save(onlyChangedFields(surgeryPatch(values), profile));
  };

  return (
    <SetupLayout
      step={1}
      heading={profileStrings.surgery.heading}
      intro={profileStrings.surgery.intro}
      onNext={onNext}
      onSkip={() => void save({})}
    >
      <SaveErrorBanner failures={failures} />
      <SurgeryFields values={values} onChange={change} errors={errors} today={today} />
    </SetupLayout>
  );
}
