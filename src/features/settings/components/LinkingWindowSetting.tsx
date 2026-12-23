// "Linking symptoms to meals" (spec 005 AC39, DM-005-7): Look back 4 h · 6 h · 8 h · 12 h → `reactionWindowMinutes`
// (240/360/480/720, default 6 h) through SettingsService (`settings.updated`). It only changes which meals are
// suggested; stored `mealIds` are never touched.
import { useServices } from '../../../app/providers';
import { SegmentedControl } from '../../../ui/SegmentedControl';
import { useSettings } from '../hooks/useSettings';
import { settingsStrings } from '../strings';
import { cardClass, headingClass, sectionClass } from '../../../ui/classes';

const WINDOW_MINUTES = ['240', '360', '480', '720'] as const;

export function LinkingWindowSetting() {
  const { services } = useServices();
  const settings = useSettings();
  const copy = settingsStrings.preferences.linking;
  return (
    <section className={sectionClass} aria-labelledby="prefs-linking">
      <h2 id="prefs-linking" className={headingClass}>
        {copy.heading}
      </h2>
      <div className={cardClass}>
        <SegmentedControl
          label={copy.lookBack}
          options={WINDOW_MINUTES.map((value) => ({ value, label: copy.hours(Number(value) / 60) }))}
          value={settings === undefined ? undefined : String(settings.reactionWindowMinutes)}
          onChange={(value) => void services.settings.update({ reactionWindowMinutes: Number(value) })}
        />
      </div>
    </section>
  );
}
