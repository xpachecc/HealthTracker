// "How strong?" (spec 005 AC12, AC13, AC17): one ScalePicker (unset by default, "0 = Barely there · 10 = Worst",
// value announced with its word) or, with "Set severity for each", one per selected symptom.
import { ScalePicker } from '../../../ui/ScalePicker';
import type { ReactionFormState } from '../hooks/useReactionDraft';
import { reactionStrings as s } from '../strings';

const anchors = { low: s.details.anchorLow, high: s.details.anchorHigh };

export interface SeverityPickersProps {
  form: ReactionFormState;
  labels: readonly string[];
  change(next: ReactionFormState): void;
}

export function SeverityPickers({ form, labels, change }: SeverityPickersProps) {
  return (
    <div className="reaction-severity">
      {form.perSymptomSeverity && form.symptoms.length > 0 ? (
        form.symptoms.map((symptom, index) => (
          <ScalePicker
            key={index}
            label={s.details.severityFor(labels[index] ?? '')}
            polarity="symptom"
            anchors={anchors}
            value={symptom.severity}
            onChange={(severity) =>
              change({
                ...form,
                symptoms: form.symptoms.map((other, i) => (i === index ? { ...other, severity } : other)),
              })
            }
          />
        ))
      ) : (
        <ScalePicker
          label={s.details.severityLabel}
          polarity="symptom"
          anchors={anchors}
          value={form.severity}
          onChange={(severity) => change({ ...form, severity })}
        />
      )}
      {form.symptoms.length >= 2 && (
        <label className="reaction-radio">
          <input
            type="checkbox"
            checked={form.perSymptomSeverity}
            onChange={() => change({ ...form, perSymptomSeverity: !form.perSymptomSeverity })}
          />
          {s.details.perSymptom}
        </label>
      )}
    </div>
  );
}
