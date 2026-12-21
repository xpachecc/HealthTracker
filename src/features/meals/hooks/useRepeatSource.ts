// "Repeat yesterday's <type>" candidate (spec 004 §B12, AC3): the latest live meal on today − 1 whose type is the
// default type for now; `undefined` (chip hidden) when there is none.
import { useLiveQuery } from 'dexie-react-hooks';
import { useServices } from '../../../app/providers';
import { previousLocalDate, repeatCandidate } from '../../../domain/meals/repeat';
import type { Meal } from '../../../domain/schemas/meal';
import { useToday } from '../../_shared';
import { defaultTypeAt } from '../components/meal-form-state';

export function useRepeatSource(): Meal | undefined {
  const { repos, clock } = useServices();
  const today = useToday();
  const mealType = defaultTypeAt(clock.now(), clock.tz());
  return useLiveQuery(
    async () => repeatCandidate(await repos.meals.listByLocalDate(previousLocalDate(today)), today, mealType),
    [repos.meals, today, mealType],
  );
}
