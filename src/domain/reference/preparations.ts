// Preparation reference (DATA_MODEL §2, spec 004 DM-004-4, ADR-0013). Codes are a persistent contract; labels are
// resolved from `features/meals/strings.ts` by code. `as_is` (label "As is") comes first.
import { z } from 'zod';

export const PREPARATION_CODES = [
  'as_is',
  'raw',
  'boiled',
  'steamed',
  'baked',
  'fried',
  'grilled',
  'pureed',
  'other',
] as const;
export const Preparation = z.enum(PREPARATION_CODES);
export type Preparation = z.infer<typeof Preparation>;
