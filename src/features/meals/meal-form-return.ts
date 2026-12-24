// Public "log a meal and come back" entry (spec 005 AC4, plan 005-D3): another feature opens the new-meal form with a
// return path; after Save the meal form goes to that path with the new meal's id in router state. Ids only — never
// entry content — travel through the router.

/** Router state of `/log/meal/new` when opened for a return. */
export interface MealFormReturnState {
  returnTo: string;
  /** The Journal day the other form was opened from (spec 016). */
  day?: string;
}

/** Router state of the return path after the meal was saved. */
export interface MealLoggedState {
  loggedMealId: string;
  day?: string;
}

/** Opens the new-meal form; after Save it navigates to `returnTo` (an in-app `/log/…` path) with `loggedMealId`. */
export function openMealFormReturning(
  navigate: (path: string, options: { state: MealFormReturnState }) => void,
  returnTo: string,
  day?: string,
): void {
  navigate('/log/meal/new', { state: { returnTo, day } });
}

/** The return path from router state, accepted only for in-app `/log/` paths. */
export function returnPathOf(state: unknown): string | undefined {
  const returnTo = (state as Partial<MealFormReturnState> | null)?.returnTo;
  return typeof returnTo === 'string' && returnTo.startsWith('/log/') ? returnTo : undefined;
}

/** The id of the meal just logged by a return flow, if the router state carries one. */
export function loggedMealIdOf(state: unknown): string | undefined {
  const id = (state as Partial<MealLoggedState> | null)?.loggedMealId;
  return typeof id === 'string' ? id : undefined;
}
