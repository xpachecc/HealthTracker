// `/log/reaction/new` (`?meal=<mealId>`): the reaction form for a new entry. A `meal` id names a live meal to
// pre-select even outside the linking window (AC8); unknown or deleted ids are ignored. Back from "+ Log that meal"
// (AC4), the saved draft is restored with the new meal selected.
import { useEffect, useMemo, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { useServices } from '../../../app/providers';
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
  const [preselect, setPreselect] = useState<string | null | undefined>(mealParam === null ? null : undefined);

  useEffect(() => {
    if (mealParam === null) return;
    let active = true;
    void repos.meals.get(mealParam).then((meal) => active && setPreselect(meal?.id ?? null));
    return () => {
      active = false;
    };
  }, [repos.meals, mealParam]);

  const initial = useMemo(() => {
    if (preselect === undefined) return undefined;
    const empty = emptyReactionForm(clock.now());
    return preselect === null ? empty : { ...empty, mealIds: [preselect] };
  }, [clock, preselect]);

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
