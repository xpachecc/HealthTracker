// `reactions.csv` (spec 007 §Data "CSV files"): one row per live reaction with the derived `link_status` (spec 005
// `linkState`). A custom symptom's label is its CustomSymptom name (kept even if that symptom was later deleted).
import { CUSTOM_SYMPTOM_PREFIX } from '../../../domain/reference/symptoms';
import { linkState } from '../../../domain/reactions/link-state';
import type { Reaction } from '../../../domain/schemas/reaction';
import { code, col, instant, list, liveRows, baseColumns, type CsvColumn, type CsvFileDef } from './columns';

export type ReactionCsvRow = Reaction & { customSymptomName?: string };

const symptomColumns: CsvColumn<ReactionCsvRow>[] = [
  col('symptom_code', (r) => r.symptomCode),
  {
    name: 'symptom_code_label',
    value: (r, ctx) => r.customSymptomName ?? ctx.labels.label('symptom', r.symptomCode),
  },
];

export const reactionsCsv: CsvFileDef<ReactionCsvRow> = {
  file: 'reactions.csv',
  columns: [
    ...baseColumns<ReactionCsvRow>(),
    ...instant<ReactionCsvRow>('observed_at', (r) => r.observedAt),
    col('tz', (r) => r.tz),
    col('local_date', (r) => r.localDate),
    col('entry_group_id', (r) => r.entryGroupId),
    ...symptomColumns,
    ...code<ReactionCsvRow>('symptom_group', 'symptomGroup', (r) => r.symptomGroup),
    col('severity', (r) => r.severity),
    col('link_status', (r) => linkState(r)),
    col('not_food_related', (r) => r.notFoodRelated),
    list('meal_ids', (r) => r.mealIds),
    ...code<ReactionCsvRow>('pain_location', 'painLocation', (r) => r.painLocation),
    col('vomit_count', (r) => r.vomitCount),
    col('onset_minutes', (r) => r.onsetMinutes),
    col('duration_minutes', (r) => r.durationMinutes),
    col('notes', (r) => r.notes),
  ],
  rows: ({ tables }) => {
    const names = new Map(tables.customSymptoms.map((s) => [`${CUSTOM_SYMPTOM_PREFIX}${s.id}`, s.name]));
    return liveRows(tables.reactions)
      .sort((a, b) => Date.parse(a.observedAt) - Date.parse(b.observedAt))
      .map((reaction) => {
        const customSymptomName = names.get(reaction.symptomCode);
        return customSymptomName === undefined ? reaction : { ...reaction, customSymptomName };
      });
  },
};
