import { useState, type ComponentType } from 'react';
import { useNavigate } from 'react-router-dom';
import { useServices } from '../../../app/providers';
import { SaveErrorBanner } from '../../../ui/SaveErrorBanner';
import { useDraft, useToday, type UseDraftResult } from '../../_shared';
import {
  dietStageStrings,
  StagePicker,
  stageShortLabel,
  useCurrentStage,
  useSetInitialStage,
  type SetInitialStage,
  type StagePickerProps,
} from '../../diet-stages';
import { LocalDateField } from '../../profile';
import { SETUP_STEP_PATHS } from '../routes';
import { onboardingStrings as s } from '../strings';
import { SetupLayout } from './SetupLayout';
import { labelClass } from '../../../ui/classes';

export const SETUP_STAGE_DRAFT = 'setup-stage';

interface StageValues {
  code?: string;
  /** `YYYY-MM-DD`; defaults to today. */
  since: string;
}

export interface SetupStageProps {
  /** Injection points for tests; default to the diet-stages feature's public exports (spec 003). */
  Picker?: ComponentType<StagePickerProps>;
  setInitialStage?: SetInitialStage;
}

/** `/setup/stage` — step 3 host (spec 002 AC11; behaviour owned by spec 003). */
export function SetupStage({ Picker = StagePicker, setInitialStage }: SetupStageProps) {
  const fromFeature = useSetInitialStage();
  const draft = useDraft<StageValues>(SETUP_STAGE_DRAFT);
  const today = useToday();
  const current = useCurrentStage();
  if (!draft.loaded || current === undefined) return null;
  return (
    <StageStep
      initial={draft.draft ?? { since: today }}
      draft={draft}
      Picker={Picker}
      setInitialStage={setInitialStage ?? fromFeature}
      currentLabel={current === null ? undefined : stageShortLabel(current.stageCode)}
    />
  );
}

interface StageStepProps {
  initial: StageValues;
  draft: UseDraftResult<StageValues>;
  Picker: ComponentType<StagePickerProps>;
  setInitialStage: SetInitialStage | undefined;
  /**
   * Label of a stage that already exists (a retry after a failed step save, or Back to step 3). Then the step shows
   * "Current: …" and Next only records the step (user decision 2026-10-25); stage changes go through Change stage.
   */
  currentLabel: string | undefined;
}

function StageStep({ initial, draft, Picker, setInitialStage, currentLabel }: StageStepProps) {
  const navigate = useNavigate();
  const { services } = useServices();
  const today = useToday();
  const [values, setValues] = useState(initial);
  const [failures, setFailures] = useState(0);

  const change = (next: StageValues) => {
    setValues(next);
    draft.save(next);
  };

  const finish = async (createEntry: boolean) => {
    try {
      if (createEntry && currentLabel === undefined && setInitialStage && values.code !== undefined) await setInitialStage(values.code, values.since || today);
      await services.profile.saveSetupStep('stage', {});
      await draft.discard();
      navigate(SETUP_STEP_PATHS[3]);
    } catch {
      setFailures((n) => n + 1);
    }
  };

  const ready = currentLabel !== undefined || (setInitialStage !== undefined && values.code !== undefined);
  return (
    <SetupLayout
      step={3}
      heading={s.stage.heading}
      intro={s.stage.intro}
      onNext={() => void finish(true)}
      onSkip={() => void finish(false)}
      nextDisabledReason={ready ? undefined : s.stage.pickFirst}
    >
      <SaveErrorBanner failures={failures} />
      {currentLabel !== undefined ? (
        <p className={labelClass}>{dietStageStrings.change.current(currentLabel)}</p>
      ) : (
        <>
          <Picker value={values.code} onChange={(code) => change({ ...values, code })} />
          <LocalDateField label={s.stage.since} value={values.since} max={today} onChange={(since) => change({ ...values, since })} />
        </>
      )}
    </SetupLayout>
  );
}
