// "How long?" (spec 005 AC19): Still going · <30 min · 30–60 min · 1–3 h · 3 h+ · Custom (typed 0–10,080 minutes).
import { DURATION_BUCKETS } from '../../../domain/reactions/onset';
import { REACTION_LIMITS } from '../../../domain/schemas/reaction';
import type { ReactionFormState } from '../hooks/useReactionDraft';
import { reactionStrings as s } from '../strings';
import { chipClass, fieldClass, fieldGroupClass, labelClass, optionGridClass } from '../../../ui/classes';

type Duration = ReactionFormState['duration'];

export function DurationChips({ value, onChange }: { value: Duration; onChange(value: Duration): void }) {
  const custom = value !== undefined && 'customMinutes' in value;
  return (
    <div role="radiogroup" aria-label={s.details.durationLabel} className={fieldGroupClass}>
      <p className={labelClass}>{s.details.durationLabel}</p>
      <div className={optionGridClass}>
        {DURATION_BUCKETS.map((bucket) => {
          const checked = value !== undefined && 'bucket' in value && value.bucket === bucket.code;
          return (
            <button
              key={bucket.code}
              type="button"
              role="radio"
              aria-checked={checked}
              className={chipClass(checked)}
              onClick={() => onChange(checked ? undefined : { bucket: bucket.code })}
            >
              {checked && <span aria-hidden="true">✓ </span>}
              {bucket.label}
            </button>
          );
        })}
        <button
          type="button"
          role="radio"
          aria-checked={custom}
          className={chipClass(custom)}
          onClick={() => onChange(custom ? undefined : { customMinutes: 0 })}
        >
          {custom && <span aria-hidden="true">✓ </span>}
          {s.details.customDuration}
        </button>
      </div>
      {custom && (
        <label className={fieldGroupClass}>
          <span className={labelClass}>{s.details.customMinutesLabel}</span>
          <input
            className={fieldClass}
            type="number"
            inputMode="numeric"
            min={0}
            max={REACTION_LIMITS.minutesMax}
            value={value.customMinutes}
            onChange={(event) => {
              const minutes = Number.parseInt(event.target.value, 10);
              onChange({
                customMinutes: Number.isNaN(minutes) ? 0 : Math.min(REACTION_LIMITS.minutesMax, Math.max(0, minutes)),
              });
            }}
          />
        </label>
      )}
    </div>
  );
}
