// Stub (spec 001): common fields only. Finalised by spec 008.
import type { z } from 'zod';
import { BaseEntitySchema } from './common';

export const ExerciseSessionSchema = BaseEntitySchema;
export type ExerciseSession = z.infer<typeof ExerciseSessionSchema>;
