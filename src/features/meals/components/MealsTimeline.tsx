// Today's meals, newest first, with delete + Undo (spec 004 AC26, AC43). Minimal timeline contribution: other entry
// types join this slot with their own specs (plan Risks: Journal/timeline ownership).
import { useState } from 'react';
import { useServices } from '../../../app/providers';
import { appStrings } from '../../../app/strings';
import type { Meal } from '../../../domain/schemas/meal';
import { EmptyState } from '../../../ui/EmptyState';
import { Snackbar } from '../../../ui/Snackbar';
import { useToday } from '../../_shared';
import { useDailyAggregate } from '../hooks/useDailyAggregate';
import { mealStrings as s } from '../strings';
import { MealTimelineRow } from './MealTimelineRow';
import { listClass } from '../../../ui/classes';

export function MealsTimeline() {
  const { services } = useServices();
  const today = useToday();
  const day = useDailyAggregate(today);
  const [deleted, setDeleted] = useState<Meal | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  if (day === undefined) return null;

  const remove = (meal: Meal) => {
    setFailed(false);
    services.meals.deleteMeal(meal.id).then(
      () => setDeleted(meal),
      () => setFailed(true),
    );
  };
  return (
    <section aria-label={s.today.timeline}>
      {day.meals.length === 0 ? (
        <EmptyState message={appStrings.today.empty} />
      ) : (
        <ul className={listClass}>
          {day.meals.map((meal) => (
            <MealTimelineRow key={meal.id} meal={meal} onDelete={remove} />
          ))}
        </ul>
      )}
      {failed && <p role="alert">{s.today.undoFailed}</p>}
      {deleted !== undefined && (
        <Snackbar
          message={s.today.deleted(s.mealType[deleted.mealType])}
          actionLabel={s.today.undo}
          onAction={() => {
            const meal = deleted;
            setDeleted(undefined);
            services.meals.restoreMeal(meal.id).catch(() => setFailed(true));
          }}
          onDismiss={() => setDeleted(undefined)}
        />
      )}
    </section>
  );
}
