import { ScreenHeading } from '../../../app/shell/ScreenHeading';
import { useServices } from '../../../app/providers';
import type { DisplayUnits, Settings } from '../../../domain/schemas/settings';
import { SegmentedControl } from '../../../ui/SegmentedControl';
import { useSettings } from '../hooks/useSettings';
import { DayCounterPrefs } from './DayCounterPrefs';
import { LinkingWindowSetting } from './LinkingWindowSetting';
import { TrackingSections } from './TrackingSections';
import { settingsStrings } from '../strings';
import { headingClass, labelClass, metaClass, sectionClass } from '../../../ui/classes';

const UNIT_OPTIONS = {
  weight: ['kg', 'lb'],
  temperature: ['c', 'f'],
  fluid: ['ml', 'fl_oz'],
} as const;

type UnitKey = keyof typeof UNIT_OPTIONS;

/** `/more/preferences`: Units and Theme (AC25–AC27), the linking window (005 AC39), day counters and tracking sections (002). */
export function Preferences() {
  const { services } = useServices();
  const settings = useSettings();
  const { preferences: copy } = settingsStrings;

  const setUnit = (key: UnitKey, value: string) => {
    if (!settings) return;
    const units = { ...settings.units, [key]: value } as DisplayUnits;
    void services.settings.update({ units });
  };
  const setTheme = (theme: Settings['theme']) => void services.settings.update({ theme });

  const unitControl = (key: UnitKey, label: string) => (
    <div className="mb-2">
      <SegmentedControl
        label={label}
        options={UNIT_OPTIONS[key].map((value) => ({ value, label: copy.unitLabels[value] ?? value }))}
        value={settings?.units[key]}
        onChange={(value) => setUnit(key, value)}
      />
    </div>
  );

  return (
    <>
      <ScreenHeading name={settingsStrings.screens.preferences} />
      <section className={sectionClass} aria-labelledby="prefs-units">
        <h2 id="prefs-units" className={headingClass}>
          {copy.unitsHeading}
        </h2>
        <p className={metaClass}>{copy.unitsHint}</p>
        <h3 className={labelClass}>{copy.weight}</h3>
        {unitControl('weight', copy.weight)}
        <h3 className={labelClass}>{copy.temperature}</h3>
        {unitControl('temperature', copy.temperature)}
        <h3 className={labelClass}>{copy.fluids}</h3>
        {unitControl('fluid', copy.fluids)}
      </section>
      <section className={sectionClass} aria-labelledby="prefs-theme">
        <h2 id="prefs-theme" className={headingClass}>
          {copy.theme}
        </h2>
        <SegmentedControl<Settings['theme']>
          label={copy.theme}
          options={(['system', 'light', 'dark'] as const).map((value) => ({
            value,
            label: copy.themeLabels[value] ?? value,
          }))}
          value={settings?.theme}
          onChange={setTheme}
        />
      </section>
      <LinkingWindowSetting />
      <DayCounterPrefs />
      <TrackingSections />
    </>
  );
}
