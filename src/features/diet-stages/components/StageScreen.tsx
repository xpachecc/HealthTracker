import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useServices } from '../../../app/providers';
import { ProgressFrame } from '../../../app/shell/ProgressScreen';
import type { DietStageEntry } from '../../../domain/schemas/diet-stage-entry';
import { Disclosure } from '../../../ui/Disclosure';
import { EmptyState } from '../../../ui/EmptyState';
import { useStageHistory } from '../hooks/useStageHistory';
import { dietStageStrings as s } from '../strings';
import { sinceLine } from './format';
import { SetStageSheet } from './SetStageSheet';
import { StageAbout } from './StageAbout';
import { StageHistory } from './StageHistory';
import { StageUndoSnackbar } from './StageUndoSnackbar';
import { stageShortLabel } from './stage-labels';
import { buttonClass, cardClass, labelClass, metaClass } from '../../../ui/classes';

function CurrentStageCard({ entry }: { entry: DietStageEntry }) {
  const { clock } = useServices();
  const navigate = useNavigate();
  return (
    <section aria-labelledby="stage-current-heading" className="flex flex-col gap-3">
      <h2 id="stage-current-heading" className="text-title">
        {s.screen.currentHeading}
      </h2>
      <div className={`${cardClass} flex flex-col gap-2`}>
        <p className={labelClass}>{stageShortLabel(entry.stageCode)}</p>
        <p className={metaClass}>{sinceLine(entry, clock.now(), clock.tz())}</p>
        <p>{s.stage.description[entry.stageCode]}</p>
        <Disclosure summary={s.screen.aboutThisStage}>
          <StageAbout code={entry.stageCode} showDescription={false} />
        </Disclosure>
      </div>
      <button
        type="button"
        className={buttonClass('primary')}
        onClick={() => navigate('/progress/stage/change')}
      >
        {s.screen.changeStage}
      </button>
    </section>
  );
}

/** `/progress/stage` (spec 003 AC5, AC7, AC15, AC16; UX §6.10). */
export function StageScreen() {
  const history = useStageHistory();
  const [setting, setSetting] = useState(false);
  const open = history?.find((entry) => entry.endedAt === undefined);
  return (
    <ProgressFrame segmentId="stage">
      {history !== undefined && open === undefined && (
        <>
          <EmptyState
            message={s.screen.empty}
            action={
              <button type="button" className={buttonClass('primary')} onClick={() => setSetting(true)}>
                {s.screen.setStage}
              </button>
            }
          />
          <SetStageSheet open={setting} onClose={() => setSetting(false)} />
        </>
      )}
      {open !== undefined && history !== undefined && (
        <>
          <CurrentStageCard entry={open} />
          <StageHistory entries={history} />
        </>
      )}
      <p className={`${metaClass} mt-2`}>{s.screen.footer}</p>
      <StageUndoSnackbar />
    </ProgressFrame>
  );
}
