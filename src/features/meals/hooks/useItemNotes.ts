// Inline stage/constraint notes for the meal form (spec 004 AC16–AC23): wraps `MealService.previewNotes`, which runs
// the same pure rules as save, with the live stage history and profile.
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { useServices } from '../../../app/providers';
import type { ItemNote, NoteFood } from '../../../application/meals/build-notes';
import { normalizeName } from '../../../domain/foods/normalize';
import type { Food } from '../../../domain/schemas/food';
import { useProfile } from '../../profile';
import { useStageHistory } from '../../diet-stages';
import type { MealFormState } from './useMealDraft';

/**
 * The food each item will link: its picked food while name and brand still match; else the live food with that name
 * and brand; else the unbranded template's stage/tags (AC15); else `undefined` (a new food without template).
 */
export function noteFoodFor(item: MealFormState['items'][number], foods: readonly Food[]): NoteFood | undefined {
  const nameKey = normalizeName(item.foodName);
  const brandKey = normalizeName(item.brand ?? '');
  const byKey = (brand: string) => foods.find((f) => f.nameKey === nameKey && normalizeName(f.brand ?? '') === brand);
  const picked = foods.find((f) => f.id === item.foodId);
  if (picked !== undefined && picked.nameKey === nameKey && normalizeName(picked.brand ?? '') === brandKey)
    return picked;
  const exact = byKey(brandKey);
  if (exact !== undefined) return exact;
  const template = brandKey === '' ? undefined : byKey('');
  return template === undefined
    ? undefined
    : { name: item.foodName.trim(), nameKey, tags: template.tags, earliestStage: template.earliestStage };
}

export interface ItemNotesResult {
  notes: ItemNote[];
  /** False while stage history, profile or foods are still loading. */
  loaded: boolean;
}

export function useItemNotes(form: Pick<MealFormState, 'eatenAt' | 'items'>): ItemNotesResult {
  const { repos, services } = useServices();
  const stageEntries = useStageHistory();
  const profile = useProfile();
  // Includes hidden foods (an exact name re-adds them) but never deleted ones.
  const foods = useLiveQuery(() => repos.foods.all(), [repos.foods]);
  return useMemo(() => {
    if (stageEntries === undefined || profile === undefined || foods === undefined) return { notes: [], loaded: false };
    // An item without a preparation yet is checked without a preparation modifier (as "As is"), so its note shows
    // as soon as it is added (AC16).
    const items = form.items.filter((item) => item.foodName.trim() !== '');
    const draft = {
      eatenAt: form.eatenAt,
      mealType: 'snack' as const,
      items: items.map((item) => ({ ...item, preparation: item.preparation ?? 'as_is' })),
    };
    const notes = services.meals.previewNotes(draft, {
      foods: items.map((item) => noteFoodFor(item, foods)),
      stageEntries,
      profile: profile ?? undefined,
    });
    return { notes, loaded: true };
  }, [stageEntries, profile, foods, form.eatenAt, form.items, services.meals]);
}
