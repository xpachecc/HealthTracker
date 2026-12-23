import { useState } from 'react';
import { useServices } from '../../../app/providers';
import { StageCodeSchema } from '../../../domain/schemas/diet-stage-entry';
import { SaveErrorBanner } from '../../../ui/SaveErrorBanner';
import { Sheet } from '../../../ui/Sheet';
import { useToday } from '../../_shared';
import { LocalDateField } from '../../profile';
import { dietStageStrings as s } from '../strings';
import { StagePicker } from './StagePicker';
import { buttonClass, metaClass } from '../../../ui/classes';

/** Empty-state "Set stage" (AC5): picker + Since date → `DietStageService.setInitialStage` (AC4). */
export function SetStageSheet({ open, onClose }: { open: boolean; onClose(): void }) {
  const { services } = useServices();
  const today = useToday();
  const [code, setCode] = useState<string | undefined>(undefined);
  const [since, setSince] = useState(today);
  const [failures, setFailures] = useState(0);

  const save = async () => {
    if (code === undefined) return;
    try {
      await services.dietStages.setInitialStage(StageCodeSchema.parse(code), since || today);
      onClose();
    } catch {
      setFailures((n) => n + 1);
    }
  };

  return (
    <Sheet open={open} title={s.setSheet.title} closeLabel={s.setSheet.cancel} onClose={onClose}>
      <SaveErrorBanner failures={failures} />
      <StagePicker value={code} onChange={setCode} />
      <LocalDateField label={s.setSheet.since} value={since} max={today} onChange={setSince} />
      {code === undefined && <p className={metaClass}>{s.setSheet.pickFirst}</p>}
      <button
        type="button"
        className={buttonClass('primary')}
        disabled={code === undefined}
        onClick={() => void save()}
      >
        {s.setSheet.save}
      </button>
    </Sheet>
  );
}
