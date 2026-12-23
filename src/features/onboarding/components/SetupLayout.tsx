import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ScreenHeading } from '../../../app/shell/ScreenHeading';
import { StickySaveBar } from '../../../ui/StickySaveBar';
import { previousSetupPath, SETUP_STEP_COUNT } from '../routes';
import { onboardingStrings as s } from '../strings';
import { buttonClass, metaClass } from '../../../ui/classes';

export interface SetupLayoutProps {
  /** 1-based step number. */
  step: number;
  heading: string;
  intro?: string;
  children: ReactNode;
  onNext(): void;
  onSkip(): void;
  /** When set, Next is disabled and the reason is shown (UX rule: visible reason, never a silent disable). */
  nextDisabledReason?: string;
}

/** Shared setup chrome (AC19): Back, "Step n of 5" dots, content, sticky Skip for now / Next|Finish bar. */
export function SetupLayout({ step, heading, intro, children, onNext, onSkip, nextDisabledReason }: SetupLayoutProps) {
  const navigate = useNavigate();
  const progress = s.layout.step(step, SETUP_STEP_COUNT);
  return (
    <div className="flex min-h-[calc(100dvh-2rem)] flex-col gap-4 [&>.ui-sticky-save]:-mx-(--gutter) [&>.ui-sticky-save]:mt-auto">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" className={buttonClass('text')} onClick={() => navigate(previousSetupPath(step))}>
          ‹ {s.layout.back}
        </button>
        <p className={`${metaClass} flex gap-2`}>
          <span>{progress}</span>
          <span className="tracking-widest" aria-hidden="true">
            {Array.from({ length: SETUP_STEP_COUNT }, (_, i) => (i < step ? '●' : '○')).join('')}
          </span>
        </p>
      </div>
      <ScreenHeading name={s.screens.setup} text={heading} />
      {intro && <p>{intro}</p>}
      {children}
      <StickySaveBar
        label={step === SETUP_STEP_COUNT ? s.layout.finish : s.layout.next}
        onSave={onNext}
        disabledReason={nextDisabledReason}
        secondary={{ label: s.layout.skip, onClick: onSkip }}
      />
    </div>
  );
}
