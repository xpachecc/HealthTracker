// CustomSymptom (DATA_MODEL §3.8, spec 005 B8). Strict. Referenced by reactions as `custom:<id>`. `nameKey` is derived
// with `normalizeName` (spec 004); uniqueness vs live custom symptoms and built-in labels is enforced by
// CustomSymptomService, not here. `group` is fixed at creation (reactions snapshot `symptomGroup`).
import { z } from 'zod';
import { SymptomGroup } from '../reference/symptoms';
import { BaseEntitySchema, limitedText } from './common';

export const CUSTOM_SYMPTOM_LIMITS = { name: 60 } as const;

export const CustomSymptomSchema = BaseEntitySchema.extend({
  name: limitedText(CUSTOM_SYMPTOM_LIMITS.name),
  /** Normalized `name`; indexed. */
  nameKey: z.string().min(1),
  group: SymptomGroup,
}).strict();

export type CustomSymptom = z.infer<typeof CustomSymptomSchema>;
export type CustomSymptomInput = z.input<typeof CustomSymptomSchema>;
