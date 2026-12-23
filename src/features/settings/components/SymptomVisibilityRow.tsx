// One symptom with a Hide/Show toggle (spec 005 AC16): writes `settings.hiddenSymptomCodes` through SettingsService.
import { useServices } from '../../../app/providers';
import { settingsStrings } from '../strings';
import { buttonClass, metaClass, rowClass } from '../../../ui/classes';

export function SymptomVisibilityRow({ code, name, hidden }: { code: string; name: string; hidden: boolean }) {
  const { services } = useServices();
  const copy = settingsStrings.symptoms;
  return (
    <li className={`${rowClass} flex-wrap justify-between`}>
      <span>
        {name}
        {hidden && <span className={metaClass}> · {copy.hidden}</span>}
      </span>
      <button
        type="button"
        className={`${buttonClass('text')} ms-auto`}
        aria-label={hidden ? copy.show(name) : copy.hide(name)}
        aria-pressed={hidden}
        onClick={() => void (hidden ? services.settings.unhideSymptom(code) : services.settings.hideSymptom(code))}
      >
        {hidden ? copy.showShort : copy.hideShort}
      </button>
    </li>
  );
}
