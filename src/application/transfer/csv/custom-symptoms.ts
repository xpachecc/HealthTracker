// `custom_symptoms.csv` (spec 007 §Data "CSV files"): one row per live custom symptom; `hidden` when its
// `custom:<id>` code is in `settings.hiddenSymptomCodes`.
import { CUSTOM_SYMPTOM_PREFIX } from '../../../domain/reference/symptoms';
import type { CustomSymptom } from '../../../domain/schemas/custom-symptom';
import { baseColumns, code, col, liveRows, type CsvFileDef } from './columns';

export type CustomSymptomCsvRow = CustomSymptom & { hidden: boolean };

export const customSymptomsCsv: CsvFileDef<CustomSymptomCsvRow> = {
  file: 'custom_symptoms.csv',
  columns: [
    ...baseColumns<CustomSymptomCsvRow>(),
    col('name', (r) => r.name),
    ...code<CustomSymptomCsvRow>('group', 'symptomGroup', (r) => r.group),
    col('hidden', (r) => r.hidden),
  ],
  rows: ({ tables }) => {
    const hidden = new Set(liveRows(tables.settings).flatMap((settings) => settings.hiddenSymptomCodes));
    return liveRows(tables.customSymptoms).map((symptom) => ({
      ...symptom,
      hidden: hidden.has(`${CUSTOM_SYMPTOM_PREFIX}${symptom.id}`),
    }));
  },
};
