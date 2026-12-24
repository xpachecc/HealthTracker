import { buttonClass } from '../../ui/classes';
import { appStrings } from '../strings';

/** Shown when the Journal can't be read (spec 016 E8): never the "nothing here" text. */
export function JournalLoadError({ onRetry }: { onRetry(): void }) {
  return (
    <div className="flex flex-col gap-4" role="alert">
      <p>{appStrings.journal.loadFailed}</p>
      <button type="button" className={buttonClass('secondary')} onClick={onRetry}>
        {appStrings.journal.tryAgain}
      </button>
    </div>
  );
}
