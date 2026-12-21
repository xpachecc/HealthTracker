// `settings.csv` (spec 007 §Data "CSV files"): key/value rows for display units, the linking window, module overrides
// and hidden symptoms. Never secrets: the AI key is not in settings (ADR-0012), and no `ai.*` field is written.
import { col, liveRows, type CsvFileDef } from './columns';

export interface SettingsCsvRow {
  key: string;
  value: string | number | boolean;
}

export const settingsCsv: CsvFileDef<SettingsCsvRow> = {
  file: 'settings.csv',
  columns: [col('key', (r) => r.key), col('value', (r) => r.value)],
  rows: ({ tables }) =>
    liveRows(tables.settings).flatMap((settings) => [
      { key: 'units.weight', value: settings.units.weight },
      { key: 'units.temperature', value: settings.units.temperature },
      { key: 'units.fluid', value: settings.units.fluid },
      { key: 'units.distance', value: settings.units.distance },
      { key: 'reaction_window_minutes', value: settings.reactionWindowMinutes },
      ...Object.entries(settings.modules).map(([module, enabled]) => ({
        key: `modules.${module}`,
        value: enabled === true,
      })),
      { key: 'hidden_symptom_codes', value: settings.hiddenSymptomCodes.join(';') },
    ]),
};
