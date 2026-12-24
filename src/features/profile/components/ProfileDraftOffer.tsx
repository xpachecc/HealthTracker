import { useServices } from '../../../app/providers';
import { profileStrings as s } from '../strings';
import { actionsClass, buttonClass, noteClass } from '../../../ui/classes';

/** "Continue your profile edits from <time>?" (G-AC6, AC35). */
export function ProfileDraftOffer({ updatedAt, onContinue, onDiscard }: { updatedAt: string; onContinue(): void; onDiscard(): void }) {
  const { clock } = useServices();
  const time = new Intl.DateTimeFormat(undefined, { timeZone: clock.tz(), hour: 'numeric', minute: '2-digit' }).format(new Date(updatedAt));
  return (
    <div className={noteClass} role="status">
      <p>{s.edit.draftOffer(time)}</p>
      <div className={actionsClass}>
        <button type="button" className={buttonClass('secondary')} onClick={onContinue}>
          {s.edit.continueDraft}
        </button>
        <button type="button" className={buttonClass('text')} onClick={onDiscard}>
          {s.edit.discardDraft}
        </button>
      </div>
    </div>
  );
}
