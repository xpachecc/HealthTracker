// One symptom with a Hide/Show toggle (spec 005 AC16): writes `settings.hiddenSymptomCodes` through SettingsService.
import { useServices } from '../../../app/providers';
import { settingsStrings } from '../strings';
import { buttonClass, metaClass } from '../../../ui/classes';

export function SymptomVisibilityRow({ code, name, hidden }: { code: string; name: string; hidden: boolean }) {
  const { services } = useServices();
  const copy = settingsStrings.symptoms;
  return (
    <li className="flex min-h-target flex-wrap items-center justify-between gap-2">
      <span>
        {name}
        {hidden && <span className={metaClass}> · {copy.hidden}</span>}
      </span>
      <button
        type="button"
        className={buttonClass('text')}
        aria-pressed={hidden}
        onClick={() => void (hidden ? services.settings.unhideSymptom(code) : services.settings.hideSymptom(code))}
      >
        {hidden ? copy.show(name) : copy.hide(name)}
      </button>
    </li>
  );
}
