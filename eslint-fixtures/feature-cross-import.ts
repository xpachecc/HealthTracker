// Forbidden (AC7): a feature importing another feature's internals. Linted as src/features/foods/x.ts.
import * as other from '../meals/components/Y';

export const internals = other;
