import { ScreenHeading } from '../../../app/shell/ScreenHeading';
import { useServices } from '../../../app/providers';
import type { DisplayUnits, Settings } from '../../../domain/schemas/settings';
import { SegmentedControl } from '../../../ui/SegmentedControl';
import { useSettings } from '../hooks/useSettings';
import { DayCounterPrefs } from './DayCounterPrefs';
import { LinkingWindowSetting } from './LinkingWindowSetting';
import { TrackingSections } from './TrackingSections';
import { settingsStrings } from '../strings';
import {
  cardClass,
  headingClass,
  labelClass,
  listCardClass,
  metaClass,
  sectionClass,
  settingClass,
} from '../../../ui/classes';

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
    <div className={settingClass}>
      <h3 className={labelClass}>{label}</h3>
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
      <ScreenHeading name={settingsStrings.screens.preferences} lead={{ parent: '/more' }} />
      <section className={sectionClass} aria-labelledby="prefs-units">
        <h2 id="prefs-units" className={headingClass}>
          {copy.unitsHeading}
        </h2>
        <p className={metaClass}>{copy.unitsHint}</p>
        <div className={listCardClass}>
          {unitControl('weight', copy.weight)}
          {unitControl('temperature', copy.temperature)}
          {unitControl('fluid', copy.fluids)}
        </div>
      </section>
      <section className={sectionClass} aria-labelledby="prefs-theme">
        <h2 id="prefs-theme" className={headingClass}>
          {copy.theme}
        </h2>
        <div className={cardClass}>
          <SegmentedControl<Settings['theme']>
            label={copy.theme}
            options={(['system', 'light', 'dark'] as const).map((value) => ({
              value,
              label: copy.themeLabels[value] ?? value,
            }))}
            value={settings?.theme}
            onChange={setTheme}
          />
        </div>
      </section>
      <LinkingWindowSetting />
      <DayCounterPrefs />
      <TrackingSections />
    </>
  );
}
