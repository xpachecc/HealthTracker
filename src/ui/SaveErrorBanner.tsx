import { uiStrings } from './strings';

/** Save-error banner copy from UX §7: data is safe, what to do; after 2 failures suggest a backup. */
export function SaveErrorBanner({ failures }: { failures: number }) {
  if (failures < 1) return null;
  return (
    <div className="ui-save-error" role="alert">
      <p>{uiStrings.saveError.message}</p>
      {failures >= 2 && <p>{uiStrings.saveError.repeated}</p>}
    </div>
  );
}
