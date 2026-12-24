// Route screens for the meal form: `/log/meal/new` (`?type=drink`, `?repeat=<mealId>`) and `/log/meal/:mealId/edit`
// (spec 004 §UX notes, §B12).
import { useEffect, useMemo, useState } from 'react';
import { homeOf, startOn, useEntryDay } from '../../_shared';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useServices } from '../../../app/providers';
import { localDateOf } from '../../../domain/dates/local-date';
import { copyMealForRepeat, previousLocalDate } from '../../../domain/meals/repeat';
import type { Meal, MealItem } from '../../../domain/schemas/meal';
import { useMealDraft, type MealFormItem, type MealFormState } from '../hooks/useMealDraft';
import { mealStrings as s } from '../strings';
import { MealForm } from './MealForm';
import { emptyForm } from './meal-form-state';
import { noteClass } from '../../../ui/classes';

/** Loads a live meal by id once: `undefined` while loading, `null` when missing or deleted. */
function useMealOnce(mealId: string | null): Meal | null | undefined {
  const { repos } = useServices();
  const [meal, setMeal] = useState<Meal | null | undefined>(mealId === null ? null : undefined);
  useEffect(() => {
    if (mealId === null) return;
    let active = true;
    void repos.meals.get(mealId).then((row) => active && setMeal(row ?? null));
    return () => {
      active = false;
    };
  }, [repos.meals, mealId]);
  return meal;
}

export function NewMealScreen() {
  const { clock, ids, env } = useServices();
  const [params] = useSearchParams();
  const drinkMode = params.get('type') === 'drink';
  const repeatId = params.get('repeat');
  const draft = useMealDraft();
  const source = useMealOnce(repeatId);
  const day = useEntryDay();

  const prepared = useMemo(() => {
    if (source === undefined) return undefined;
    const now = clock.now();
    // An unknown or deleted repeat source opens an empty form, without an error (§B12).
    if (source === null) return { initial: emptyForm(startOn(day, now, clock.tz()), clock.tz(), drinkMode), banner: undefined };
    const copy = copyMealForRepeat(source, ids, now);
    const today = localDateOf(now, clock.tz());
    const sourceDay =
      source.localDate === today
        ? s.repeat.today
        : source.localDate === previousLocalDate(today)
          ? s.repeat.yesterday
          : new Intl.DateTimeFormat(env.locale, { month: 'short', day: 'numeric', timeZone: source.tz }).format(
              new Date(source.eatenAt),
            );
    const initial: MealFormState = {
      eatenAt: copy.eatenAt,
      mealType: copy.mealType,
      mealTypeTouched: true,
      drinkMode: copy.mealType === 'drink',
      items: copy.items.map(loadedItem),
    };
    return { initial, banner: s.repeat.banner(sourceDay, s.mealType[copy.mealType]) };
  }, [source, clock, ids, env.locale, drinkMode, day]);

  if (!draft.loaded || prepared === undefined) return null;
  return (
    <MealForm
      key={`${drinkMode ? 'drink' : 'meal'}:${repeatId ?? ''}`}
      mode={{ kind: 'new' }}
      initial={prepared.initial}
      draft={draft}
      focusSave={prepared.banner !== undefined}
      banner={
        prepared.banner === undefined ? undefined : <p className={noteClass}>{prepared.banner}</p>
      }
    />
  );
}

/** A stored item loaded into the form, remembering the name and brand it was loaded with (review 004 B-1). */
function loadedItem(item: MealItem): MealFormItem {
  return { ...item, loadedName: item.foodName, ...(item.brand !== undefined ? { loadedBrand: item.brand } : {}) };
}

export function formFromMeal(meal: Meal): MealFormState {
  return {
    eatenAt: meal.eatenAt,
    mealType: meal.mealType,
    mealTypeTouched: true,
    drinkMode: meal.mealType === 'drink',
    ...(meal.notes !== undefined ? { notes: meal.notes } : {}),
    items: meal.items.map(loadedItem),
  };
}

export function EditMealScreen() {
  const { mealId = '' } = useParams();
  const navigate = useNavigate();
  const draft = useMealDraft(mealId);
  const meal = useMealOnce(mealId);
  const day = useEntryDay();

  useEffect(() => {
    // An edit draft whose meal no longer exists is discarded when opened (DATA_MODEL §3.13).
    if (meal === null && draft.loaded) void draft.discard().then(() => navigate(homeOf(day), { replace: true }));
  }, [meal, draft, navigate, day]);

  const initial = useMemo(() => (meal ? formFromMeal(meal) : undefined), [meal]);
  if (!draft.loaded || initial === undefined) return null;
  return <MealForm mode={{ kind: 'edit', mealId }} initial={initial} draft={draft} />;
}
