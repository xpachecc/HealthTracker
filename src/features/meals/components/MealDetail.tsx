// Meal detail `/log/meal/:mealId` (spec 004 AC4, AC25; UX §6.4): when, the stage at `eatenAt`, items with links to
// their foods ("This food was deleted" for deleted foods, B13), the saved notes, Edit and Log again.
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, type ComponentType } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useEnabledModules, useServices } from '../../../app/providers';
import { ScreenHeading } from '../../../app/shell/ScreenHeading';
import { stageAt } from '../../../domain/diet/stage-at';
import type { MealItem } from '../../../domain/schemas/meal';
import { AlertCard } from '../../../ui/AlertCard';
import { stageShortLabel, useStageHistory } from '../../diet-stages';
import { useEntryDay } from '../../_shared';
import { mealStrings as s } from '../strings';
import { summaryOf } from './ItemRow';
import { useGoBack } from './MealForm';
import { buttonClass, cardClass, listClass, metaClass } from '../../../ui/classes';

export function MealDetail() {
  const { mealId = '' } = useParams();
  const { repos, services, env } = useServices();
  const goBack = useGoBack();
  const day = useEntryDay();

  // UX F4: opening the meal detail marks its notes read (plan 004-E7). A failure leaves them unread; nothing is logged.
  useEffect(() => {
    void repos.meals
      .get(mealId)
      .then((meal) => (meal === undefined ? 0 : services.alerts.markMealNotesRead(meal)))
      .catch(() => undefined);
  }, [repos.meals, services.alerts, mealId]);
  const history = useStageHistory();
  // Sections other modules add (spec 005: "Symptoms logged after this meal").
  const sections = useEnabledModules()
    .flatMap((module) => module.mealDetailSections ?? [])
    .sort((a, b) => a.order - b.order)
    .map((section) => ({ id: section.id, Component: section.component as ComponentType<{ mealId: string }> }));
  const data = useLiveQuery(async () => {
    const meal = await repos.meals.get(mealId);
    if (meal === undefined) return null;
    const foods = await repos.foods.getMany(meal.foodIds, { includeDeleted: true });
    const alerts = await repos.alerts.listForMeal(meal);
    return { meal, foods: new Map(foods.map((food) => [food.id, food])), alerts };
  }, [repos, mealId]);
  if (data === undefined || history === undefined) return null;
  // A missing or deleted meal shows nothing (the timeline no longer links to it).
  if (data === null) return null;

  const { meal, foods, alerts } = data;
  const type = s.mealType[meal.mealType];
  const stage = stageAt(history, meal.eatenAt);
  const when = new Intl.DateTimeFormat(env.locale, {
    timeZone: meal.tz,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
    .format(new Date(meal.eatenAt))
    .replace(/, (\d)/, ' · $1');
  const notesFor = (item: MealItem) =>
    alerts.filter((alert) => alert.relatedType === 'meal_item' && alert.relatedId === item.id);

  return (
    <div className="flex flex-col gap-4">
      <ScreenHeading name={type} lead={{ label: s.detail.back, onClick: goBack }} />
      <div className="flex items-center justify-between gap-2">
        <p className={metaClass}>
          {when} · {stage === undefined ? s.detail.noStage : stageShortLabel(stage.stageCode)}
        </p>
        <Link to={`/log/meal/${meal.id}/edit`} state={{ day }} className={`${buttonClass('text')} me-[-13px] flex-none`}>
          {s.detail.edit}
        </Link>
      </div>
      <ul className={listClass}>
        {meal.items.map((item) => {
          const food = foods.get(item.foodId);
          return (
            <li key={item.id} className={`${cardClass} flex flex-col gap-2`}>
              <Link to={`/progress/foods/${item.foodId}`} className="-mt-3 -mb-2 flex min-h-target items-center font-semibold">
                {item.foodName}
              </Link>
              {food?.deletedAt !== undefined && <span className={metaClass}>{s.detail.deletedFood}</span>}
              <span className={metaClass}>{[summaryOf(item), item.brand].filter(Boolean).join(' · ')}</span>
              {notesFor(item).map((alert) => (
                <AlertCard key={alert.id} variant="info" label={s.notes.label}>
                  <p>{alert.message}</p>
                </AlertCard>
              ))}
            </li>
          );
        })}
      </ul>
      {meal.notes !== undefined && <p>{meal.notes}</p>}
      <Link to={`/log/meal/new?repeat=${meal.id}`} state={{ day }} className={buttonClass('secondary')}>
        {s.detail.logAgain}
      </Link>
      {sections.map(({ id, Component }) => (
        <Component key={id} mealId={meal.id} />
      ))}
    </div>
  );
}
