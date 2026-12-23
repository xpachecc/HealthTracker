import { useEnabledModules, useServices } from '../../../app/providers';
import type { ModuleId } from '../../../application/modules/types';
import { useSettings } from '../hooks/useSettings';
import { settingsStrings } from '../strings';
import { choiceRowClass, headingClass, listCardClass, metaClass, sectionClass } from '../../../ui/classes';

const s = settingsStrings.preferences.tracking;

/**
 * Preferences → "Tracking sections" (spec 002 AC31, OQ-000-11): one switch per optional, release-flag-on module from
 * the registry (`ai-notes` excluded — its switch is `settings.ai.enabled`, spec 011). Writes `settings.modules[id]`;
 * logged data is never touched.
 */
export function TrackingSections() {
  const { modules, env, services } = useServices();
  const enabled = new Set(useEnabledModules().map((module) => module.id));
  const settings = useSettings();
  const optional = modules
    .all()
    .filter((module) => !module.required && module.id !== 'ai-notes')
    .filter((module) => module.releaseFlag === undefined || env.flags(module.releaseFlag))
    .filter((module) => s.modules[module.id] !== undefined);

  const toggle = (id: ModuleId, on: boolean) => {
    if (!settings) return;
    void services.settings.update({ modules: { ...settings.modules, [id]: on } });
  };

  return (
    <section className={sectionClass} aria-labelledby="prefs-tracking">
      <h2 id="prefs-tracking" className={headingClass}>
        {s.heading}
      </h2>
      <p className={metaClass}>{s.hint}</p>
      <div className={listCardClass}>
        {optional.map((module) => (
          <label key={module.id} className={choiceRowClass}>
            <input
              type="checkbox"
              role="switch"
              checked={enabled.has(module.id)}
              disabled={!settings}
              onChange={(event) => toggle(module.id, event.target.checked)}
            />
            <span>{s.modules[module.id]}</span>
          </label>
        ))}
      </div>
    </section>
  );
}
