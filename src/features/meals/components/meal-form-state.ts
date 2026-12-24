// Pure helpers for the meal form: default type from the local time (§B1), item validation (AC11–AC13) and the
// conversion to a `MealDraft` for MealService.
import type { MealDraft } from '../../../application/meals/meal-service';
import { defaultMealType } from '../../../domain/meals/default-meal-type';
import { MEAL_LIMITS, type MealType } from '../../../domain/schemas/meal';
import { parseQuantity } from '../../../domain/units/convert';
import type { MealFormItem, MealFormState } from '../hooks/useMealDraft';
import { mealStrings as s } from '../strings';

/** `HH:mm` of `instant` in `timeZone` (24 h). */
export function localTimeOf(instant: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instant);
  const part = (type: 'hour' | 'minute') => parts.find((p) => p.type === type)?.value ?? '00';
  return `${part('hour')}:${part('minute')}`;
}

export function defaultTypeAt(instant: Date, timeZone: string): MealType {
  return defaultMealType(localTimeOf(instant, timeZone));
}

export function emptyForm(now: Date, timeZone: string, drinkMode: boolean): MealFormState {
  return {
    eatenAt: now.toISOString(),
    mealType: drinkMode ? 'drink' : defaultTypeAt(now, timeZone),
    mealTypeTouched: drinkMode,
    drinkMode,
    items: [],
  };
}

/** Time change: meal type re-defaults until the user has picked one (§B1). */
export function withEatenAt(form: MealFormState, eatenAt: Date, timeZone: string): MealFormState {
  const mealType = form.mealTypeTouched ? form.mealType : defaultTypeAt(eatenAt, timeZone);
  return { ...form, eatenAt: eatenAt.toISOString(), mealType };
}

/** The meal schema refuses these times (§B2), so the form says so before Save. */
export const isInFuture = (eatenAt: string, now: Date) =>
  Date.parse(eatenAt) - now.getTime() > MEAL_LIMITS.futureToleranceMs;

/** Why a save failed, for the screen only: the error's name and field, never what was typed. */
export function failureReason(error: unknown): string {
  const { name, issues = [] } = error as { name: string; issues?: { path: (string | number)[] }[] };
  return [name, ...issues.flatMap((issue) => issue.path)].join(' ');
}

export type ItemErrorField = 'preparation' | 'preparationOther' | 'quantity';

export interface ItemError {
  field: ItemErrorField;
  message: string;
}

function quantityValid(item: MealFormItem): boolean {
  if (item.quantityText !== undefined) return parseQuantity(item.quantityText) !== null;
  return Number.isFinite(item.quantity) && item.quantity > 0 && item.quantity <= MEAL_LIMITS.quantityMax;
}

/** First problem with an item, in field order, or `undefined`. */
export function itemError(item: MealFormItem): ItemError | undefined {
  if (item.preparation === undefined) return { field: 'preparation', message: s.item.choosePreparation(item.foodName) };
  if (item.preparation === 'other' && (item.preparationOther ?? '').trim() === '') {
    return { field: 'preparationOther', message: s.item.describePreparation };
  }
  if (!quantityValid(item)) return { field: 'quantity', message: s.item.quantity };
  return undefined;
}

export function firstItemError(form: MealFormState): { itemId: string; error: ItemError } | undefined {
  for (const item of form.items) {
    const error = itemError(item);
    if (error !== undefined) return { itemId: item.id, error };
  }
  return undefined;
}

export const hasContent = (form: MealFormState) => form.items.length > 0 || (form.notes ?? '').trim() !== '';

/** Valid form → MealService draft. Callers check `firstItemError` first. */
export function toMealDraft(form: MealFormState): MealDraft {
  const notes = form.notes?.trim();
  return {
    eatenAt: form.eatenAt,
    mealType: form.mealType,
    ...(notes ? { notes } : {}),
    items: form.items.map(({ quantityText, preparation, preparationOther, ...item }) => ({
      ...item,
      preparation: preparation ?? 'as_is',
      ...(preparation === 'other' && preparationOther !== undefined
        ? { preparationOther: preparationOther.trim() }
        : {}),
      quantity: quantityText !== undefined ? (parseQuantity(quantityText) ?? item.quantity) : item.quantity,
    })),
  };
}
