import { useServices } from '../../../app/providers';
import type { DayCounters } from '../../../domain/schemas/settings';
import { useSettings } from '../hooks/useSettings';
import { settingsStrings } from '../strings';
import { choiceRowClass, headingClass, listCardClass, sectionClass } from '../../../ui/classes';

const s = settingsStrings.preferences.dayCounters;

/** Preferences → "Day counter shows" (spec 002 AC28): writes `settings.dayCounters`; no entries are touched. */
export function DayCounterPrefs() {
  const { services } = useServices();
  const settings = useSettings();
  const toggle = (key: keyof DayCounters, value: boolean) => {
    if (!settings) return;
    void services.settings.update({ dayCounters: { ...settings.dayCounters, [key]: value } });
  };
  const row = (key: keyof DayCounters, label: string) => (
    <label className={choiceRowClass}>
      <input type="checkbox" checked={settings?.dayCounters[key] ?? true} disabled={!settings} onChange={(event) => toggle(key, event.target.checked)} />
      <span>{label}</span>
    </label>
  );
  return (
    <section className={sectionClass} aria-labelledby="prefs-day-counters">
      <h2 id="prefs-day-counters" className={headingClass}>
        {s.heading}
      </h2>
      <div className={listCardClass}>
        {row('sinceSurgery', s.sinceSurgery)}
        {row('atHome', s.atHome)}
      </div>
    </section>
  );
}
