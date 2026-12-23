// Linked meals of a saved entry that have been deleted since (spec 005 AC37): shown as "Meal deleted"; the entry keeps
// the link (never rewritten), and evidence ignores the deleted meal.
import { useLiveQuery } from 'dexie-react-hooks';
import { useServices } from '../../../app/providers';
import { reactionStrings as s } from '../strings';
import { fieldGroupClass, labelClass, listClass, metaClass } from '../../../ui/classes';

export function ReactionDetail({ mealIds }: { mealIds: readonly string[] }) {
  const { repos } = useServices();
  const key = mealIds.join(',');
  const deleted = useLiveQuery(async () => {
    if (key === '') return 0;
    const meals = await repos.meals.getMany(key.split(','), { includeDeleted: true });
    return meals.filter((meal) => meal.deletedAt !== undefined).length;
  }, [repos.meals, key]);
  if (deleted === undefined || deleted === 0) return null;
  return (
    <section aria-label={s.entry.linkedMeals} className={fieldGroupClass}>
      <p className={labelClass}>{s.entry.linkedMeals}</p>
      <ul className={listClass}>
        {Array.from({ length: deleted }, (_, index) => (
          <li key={index} className={metaClass}>
            {s.entry.mealDeleted}
          </li>
        ))}
      </ul>
    </section>
  );
}
