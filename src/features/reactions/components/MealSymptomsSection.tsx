// Meal detail section "Symptoms logged after this meal" (spec 005 plan D6): the entries that link this meal, and a
// "Log symptom after this" button (`/log/reaction/new?meal=<id>`, AC8).
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { useServices } from '../../../app/providers';
import type { Meal } from '../../../domain/schemas/meal';
import { useEntryDay } from '../../_shared';
import { reactionStrings as s } from '../strings';
import { entryRowText, groupEntries } from './reaction-entry';
import { buttonClass, fieldGroupClass, labelClass, listClass } from '../../../ui/classes';

export function MealSymptomsSection({ mealId }: { mealId: string }) {
  const { repos } = useServices();
  const day = useEntryDay();
  const data = useLiveQuery(async () => {
    const reactions = await repos.reactions.listByMeal(mealId);
    const meals = await repos.meals.getMany([...new Set(reactions.flatMap((reaction) => reaction.mealIds))]);
    return {
      entries: groupEntries(reactions),
      liveMeals: new Map<string, Meal>(meals.map((meal) => [meal.id, meal])),
      customs: await repos.customSymptoms.all({ includeDeleted: true }),
    };
  }, [repos, mealId]);
  if (data === undefined) return null;
  return (
    <section aria-label={s.entry.afterMealHeading} className={fieldGroupClass}>
      <h2 className={labelClass}>{s.entry.afterMealHeading}</h2>
      {data.entries.length > 0 && (
        <ul className={listClass}>
          {data.entries.map((members) => (
            <li key={members[0]?.id}>
              <Link to={`/log/reaction/${members[0]?.id ?? ''}`} state={{ day }}>
                {entryRowText(members, data.liveMeals, data.customs)}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link to={`/log/reaction/new?meal=${mealId}`} state={{ day }} className={buttonClass('secondary')}>
        {s.entry.logAfterMeal}
      </Link>
    </section>
  );
}
