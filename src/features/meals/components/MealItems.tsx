// The add-food area (search, Recent, Favorites) and the items of the meal (spec 004 UX §6.4).
import { useLiveQuery } from 'dexie-react-hooks';
import { useServices } from '../../../app/providers';
import { MEAL_LIMITS } from '../../../domain/schemas/meal';
import type { MealFormItem, MealFormState } from '../hooks/useMealDraft';
import { mealStrings as s } from '../strings';
import { useUnitUsage } from '../hooks/useUnitUsage';
import { FoodSearch } from './FoodSearch';
import { ItemRow } from './ItemRow';
import { firstItemError, itemError } from './meal-form-state';
import { RecentChips } from './RecentChips';
import { useItemNotes } from '../hooks/useItemNotes';
import { ItemNotes } from './ItemNotes';
import { useAddFood, type FormUpdate } from './useAddFood';
import { useNoteAnnouncements } from './useNoteAnnouncements';
import { headingClass, listClass, metaClass } from '../../../ui/classes';

export interface MealItemsProps {
  form: MealFormState;
  update: FormUpdate;
  /** True after a refused Save: rows show their first problem. */
  showErrors: boolean;
  /** Increments on each refused Save; the first invalid row expands and focuses its preparation chips. */
  focusRequest: number;
}

export function MealItems({ form, update, showErrors, focusRequest }: MealItemsProps) {
  const { addFood, addNew, newItemId } = useAddFood(update, form.drinkMode);
  const full = form.items.length >= MEAL_LIMITS.maxItems;
  return (
    <>
      <FoodSearch disabled={full} onPick={(food) => void addFood(food)} onAddNew={addNew} />
      {full && <p className={metaClass}>{s.add.limit}</p>}
      <RecentChips drinkMode={form.drinkMode} disabled={full} onPick={(food) => void addFood(food)} />
      <ItemList
        form={form}
        update={update}
        showErrors={showErrors}
        focusRequest={focusRequest}
        newItemId={newItemId}
      />
    </>
  );
}

function ItemList({
  form,
  update,
  showErrors,
  focusRequest,
  newItemId,
}: MealItemsProps & { newItemId: string | undefined }) {
  const { repos } = useServices();
  const usage = useUnitUsage();
  const { notes, loaded } = useItemNotes(form);
  useNoteAnnouncements(notes, loaded);
  const foodIds = form.items.flatMap((item) => (item.foodId === undefined ? [] : [item.foodId]));
  const foods = useLiveQuery(
    async () => new Map((await repos.foods.getMany(foodIds, { includeDeleted: true })).map((food) => [food.id, food])),
    [repos.foods, foodIds.join(',')],
  );
  if (form.items.length === 0) return null;
  const invalid = showErrors ? firstItemError(form)?.itemId : undefined;
  const setItem = (next: MealFormItem) =>
    update((f) => ({ ...f, items: f.items.map((i) => (i.id === next.id ? next : i)) }));
  const remove = (id: string) => update((f) => ({ ...f, items: f.items.filter((i) => i.id !== id) }));
  return (
    <section aria-label={s.form.itemsHeading(form.items.length)} className="flex flex-col gap-2">
      <h2 className={headingClass}>{s.form.itemsHeading(form.items.length)}</h2>
      <ul className={listClass}>
        {form.items.map((item) => (
          <ItemRow
            key={item.id}
            item={item}
            startOpen={item.id === newItemId}
            food={item.foodId === undefined ? undefined : foods?.get(item.foodId)}
            foodUsage={(item.foodId === undefined ? undefined : usage.byFood.get(item.foodId)) ?? {}}
            globalUsage={usage.global}
            error={showErrors ? itemError(item) : undefined}
            focusRequest={item.id === invalid ? focusRequest : 0}
            onChange={setItem}
            onRemove={() => remove(item.id)}
            notes={<ItemNotes note={notes.find((n) => n.itemId === item.id)} foodId={item.foodId} />}
          />
        ))}
      </ul>
    </section>
  );
}
