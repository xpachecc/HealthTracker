import { useServices } from '../../../app/providers';
import { reactionStrings as s } from '../strings';

/** "Continue your symptom from 1:05 PM?" [Continue] [Start new] (G-AC6). */
export function ReactionDraftOffer({
  updatedAt,
  onContinue,
  onStartNew,
}: {
  updatedAt: string;
  onContinue(): void;
  onStartNew(): void;
}) {
  const { clock, env } = useServices();
  const time = new Intl.DateTimeFormat(env.locale, { timeZone: clock.tz(), hour: 'numeric', minute: '2-digit' }).format(
    new Date(updatedAt),
  );
  return (
    <div className="meal-note" role="status">
      <p>{s.form.draftOffer(time)}</p>
      <div className="ui-sticky-save__actions">
        <button type="button" className="ui-button ui-button--secondary" onClick={onContinue}>
          {s.form.continueDraft}
        </button>
        <button type="button" className="ui-button ui-button--text" onClick={onStartNew}>
          {s.form.startNew}
        </button>
      </div>
    </div>
  );
}
