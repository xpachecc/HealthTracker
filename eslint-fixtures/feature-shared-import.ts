// Allowed (plan 001-C5): any feature may import src/features/_shared. Linted as src/features/foods/x.ts.
import { useDraft } from '../_shared/useDraft';
import * as shared from '../_shared';

export const hooks = [useDraft, shared];
