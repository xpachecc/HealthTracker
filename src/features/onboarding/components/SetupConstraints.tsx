import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useServices } from '../../../app/providers';
import type { ProfilePatch } from '../../../application/services/profile-service';
import { CONSTRAINT_LISTS, type ConstraintList } from '../../../domain/reference/constraint-suggestions';
import { SaveErrorBanner } from '../../../ui/SaveErrorBanner';
import { useDraft, type UseDraftResult } from '../../_shared';
import { ConstraintListEditor, profileStrings, useProfile } from '../../profile';
import { SETUP_STEP_PATHS } from '../routes';
import { SetupLayout } from './SetupLayout';

export const SETUP_CONSTRAINTS_DRAFT = 'setup-constraints';

type ConstraintValues = Record<ConstraintList, string[]>;

/** `/setup/constraints` — step 4 (spec 002 AC12–AC13). */
export function SetupConstraints() {
  const profile = useProfile();
  const draft = useDraft<ConstraintValues>(SETUP_CONSTRAINTS_DRAFT);
  if (profile === undefined || !draft.loaded) return null;
  const initial = draft.draft ?? {
    allergies: profile?.allergies ?? [],
    intolerances: profile?.intolerances ?? [],
    preferences: profile?.preferences ?? [],
  };
  return <ConstraintsStep initial={initial} draft={draft} />;
}

function ConstraintsStep({ initial, draft }: { initial: ConstraintValues; draft: UseDraftResult<ConstraintValues> }) {
  const navigate = useNavigate();
  const { services } = useServices();
  const [values, setValues] = useState(initial);
  const [failures, setFailures] = useState(0);

  const change = (list: ConstraintList, entries: string[]) => {
    const next = { ...values, [list]: entries };
    setValues(next);
    draft.save(next);
  };

  const save = async (patch: ProfilePatch) => {
    try {
      await services.profile.saveSetupStep('constraints', patch);
      await draft.discard();
      navigate(SETUP_STEP_PATHS[4]);
    } catch {
      setFailures((n) => n + 1);
    }
  };

  const s = profileStrings.constraints;
  return (
    <SetupLayout step={4} heading={s.heading} intro={s.intro} onNext={() => void save(values)} onSkip={() => void save({})}>
      <SaveErrorBanner failures={failures} />
      {CONSTRAINT_LISTS.map((list) => (
        <ConstraintListEditor key={list} label={s.lists[list]} list={values[list]} onChange={(entries) => change(list, entries)} />
      ))}
    </SetupLayout>
  );
}
