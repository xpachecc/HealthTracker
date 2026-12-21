// Stub (spec 001): common fields only. Finalised by spec 009.
import type { z } from 'zod';
import { BaseEntitySchema } from './common';

export const GoalSchema = BaseEntitySchema;
export type Goal = z.infer<typeof GoalSchema>;
