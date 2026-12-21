import { useServices } from '../../../app/providers';
import { profileStrings as s } from '../strings';

/** "Continue your profile edits from <time>?" (G-AC6, AC35). */
export function ProfileDraftOffer({ updatedAt, onContinue, onDiscard }: { updatedAt: string; onContinue(): void; onDiscard(): void }) {
  const { clock } = useServices();
  const time = new Intl.DateTimeFormat(undefined, { timeZone: clock.tz(), hour: 'numeric', minute: '2-digit' }).format(new Date(updatedAt));
  return (
    <div className="profile-note" role="status">
      <p>{s.edit.draftOffer(time)}</p>
      <div className="ui-sticky-save__actions">
        <button type="button" className="ui-button ui-button--secondary" onClick={onContinue}>
          {s.edit.continueDraft}
        </button>
        <button type="button" className="ui-button ui-button--text" onClick={onDiscard}>
          {s.edit.discardDraft}
        </button>
      </div>
    </div>
  );
}
