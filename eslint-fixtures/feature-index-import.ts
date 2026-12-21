// Allowed (AC7): a feature importing another feature through its index.ts. Linted as src/features/foods/x.ts.
import * as meals from '../meals';
import * as mealsIndex from '../meals/index';

export const publicSurface = [meals, mealsIndex];
