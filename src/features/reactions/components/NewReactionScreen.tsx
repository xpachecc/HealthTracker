// `/log/reaction/new` (`?meal=<mealId>`): the reaction form for a new entry. A `meal` id names a live meal to
// pre-select even outside the linking window (AC8); unknown or deleted ids are ignored. Back from "+ Log that meal"
// (AC4), the saved draft is restored with the new meal selected.
import { useEffect, useMemo, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { useServices } from '../../../app/providers';
import type { Meal } from '../../../domain/schemas/meal';
import { startOn, useEntryDay } from '../../_shared';
import { loggedMealIdOf } from '../../meals';
import { useReactionDraft } from '../hooks/useReactionDraft';
import { ReactionForm } from './ReactionForm';
import { addMeals, emptyReactionForm } from './reaction-form-state';

export function NewReactionScreen() {
  const { clock, repos } = useServices();
  const [params] = useSearchParams();
  const location = useLocation();
  const loggedMealId = loggedMealIdOf(location.state);
  const mealParam = params.get('meal');
  const draft = useReactionDraft();
  const day = useEntryDay();
  const [preselect, setPreselect] = useState<Meal | null | undefined>(mealParam === null ? null : undefined);

  useEffect(() => {
    if (mealParam === null) return;
    let active = true;
    void repos.meals.get(mealParam).then((meal) => active && setPreselect(meal ?? null));
    return () => {
      active = false;
    };
  }, [repos.meals, mealParam]);

  const initial = useMemo(() => {
    if (preselect === undefined) return undefined;
    const start = startOn(day, clock.now(), clock.tz());
    if (preselect === null) return emptyReactionForm(start);
    // On a past day the current clock time can be before the meal; a symptom after it can't be (spec 005 B3).
    const eaten = new Date(preselect.eatenAt);
    return { ...emptyReactionForm(day !== undefined && eaten > start ? eaten : start), mealIds: [preselect.id] };
  }, [clock, preselect, day]);

  if (!draft.loaded || initial === undefined) return null;
  if (loggedMealId !== undefined) {
    const restored = addMeals(draft.draft ?? initial, [loggedMealId]);
    return (
      <ReactionForm
        key={loggedMealId}
        initial={restored}
        draft={draft}
        offerDraft={false}
        returnPath="/log/reaction/new"
      />
    );
  }
  return <ReactionForm key={mealParam ?? ''} initial={initial} draft={draft} returnPath="/log/reaction/new" />;
}
