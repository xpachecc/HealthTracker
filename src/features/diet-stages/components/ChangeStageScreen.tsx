import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ScreenHeading } from '../../../app/shell/ScreenHeading';
import type { StageCode } from '../../../domain/reference/diet-stages';
import { StageCodeSchema } from '../../../domain/schemas/diet-stage-entry';
import { useCurrentStage } from '../hooks/useCurrentStage';
import { dietStageStrings as s } from '../strings';
import { ChangeStageSheet } from './ChangeStageSheet';
import { StagePicker } from './StagePicker';
import { offerStageUndo, type StageLocationState } from './stage-undo';
import { stageShortLabel } from './stage-labels';
import { labelClass } from '../../../ui/classes';

/** `/progress/stage/change` (AC8; UX §6.10): "Current: …" and the picker; picking a stage opens the confirm sheet. */
export function ChangeStageScreen() {
  const navigate = useNavigate();
  const current = useCurrentStage();
  const [target, setTarget] = useState<StageCode | undefined>(undefined);
  if (current === undefined) return null;

  return (
    <>
      <ScreenHeading
        name={s.change.title}
        lead={{ icon: 'close', label: s.change.cancel, onClick: () => navigate('/progress/stage') }}
      />
      {current !== null && <p className={`${labelClass} mb-3`}>{s.change.current(stageShortLabel(current.stageCode))}</p>}
      <StagePicker
        value={target}
        currentCode={current?.stageCode}
        onChange={(code) => setTarget(StageCodeSchema.parse(code))}
      />
      {target !== undefined && (
        <ChangeStageSheet
          code={target}
          onClose={() => setTarget(undefined)}
          onSaved={(message, result) => {
            const state: StageLocationState = { stageUndo: offerStageUndo(message, result.undo) };
            navigate('/progress/stage', { replace: true, state });
          }}
        />
      )}
    </>
  );
}
