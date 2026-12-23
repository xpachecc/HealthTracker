// `/progress/foods/:foodId/edit` (spec 004 AC38–AC40; UX §6.11): edit the food, refuse a name + brand another live
// food has, "Delete food" (Undo) only when unused, else "Hide from recents and search".
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useServices } from '../../../app/providers';
import { ScreenHeading } from '../../../app/shell/ScreenHeading';
import { FoodNameTakenError } from '../../../application/foods/food-service';
import { SEED_FOODS } from '../../../domain/reference/seed-foods';
import type { Food } from '../../../domain/schemas/food';
import { StickySaveBar } from '../../../ui/StickySaveBar';
import { foodStrings as s } from '../strings';
import { editErrors, toPatch, valuesFrom, type FoodEditValues } from './food-edit-values';
import { offerFoodUndo, type FoodLocationState } from './food-undo';
import { FoodEditFields } from './FoodEditFields';
import { buttonClass, formClass, noteClass } from '../../../ui/classes';
import { Icon } from '../../../ui/Icon';

export function FoodEdit() {
  const { foodId = '' } = useParams();
  const { repos } = useServices();
  const data = useLiveQuery(async () => {
    const food = await repos.foods.get(foodId);
    if (food === undefined) return null;
    const referenced = (await repos.meals.listByFood(foodId, { includeDeleted: true })).length > 0;
    return { food, unused: food.useCount === 0 && !referenced };
  }, [repos, foodId]);
  if (data === undefined) return null;
  if (data === null) return <ScreenHeading name={s.edit.title} />;
  return <FoodEditForm key={data.food.id} food={data.food} unused={data.unused} />;
}

function FoodEditForm({ food, unused }: { food: Food; unused: boolean }) {
  const { services } = useServices();
  const navigate = useNavigate();
  const [values, setValues] = useState(() => valuesFrom(food));
  const [attempted, setAttempted] = useState(false);
  const [message, setMessage] = useState<string | undefined>(undefined);
  const errors = attempted ? editErrors(values) : {};
  const seed = food.seedKey === undefined ? undefined : SEED_FOODS.find((row) => row.seedKey === food.seedKey);
  const fromGuide = seed !== undefined && values.earliestStage === seed.earliestStage;
  const detail = `/progress/foods/${food.id}`;

  const save = async () => {
    setAttempted(true);
    if (Object.keys(editErrors(values)).length > 0) return;
    try {
      await services.foods.update(food.id, toPatch(values));
      navigate(detail, { replace: true });
    } catch (error) {
      setMessage(error instanceof FoodNameTakenError ? s.edit.nameTaken(error.foodName) : s.edit.saveFailed);
    }
  };
  const remove = async () => {
    try {
      const { undo } = await services.foods.deleteIfUnused(food.id);
      const state: FoodLocationState = { foodUndo: offerFoodUndo(s.list.deleted(food.name), undo) };
      navigate('/progress/foods', { replace: true, state });
    } catch {
      setMessage(s.edit.saveFailed);
    }
  };
  const hide = async () => {
    try {
      await services.foods.hide(food.id);
      setMessage(s.edit.hidden);
    } catch {
      setMessage(s.edit.saveFailed);
    }
  };

  return (
    <div className={formClass}>
      <div className="c-top-bar">
        <button type="button" className={buttonClass('text')} onClick={() => navigate(detail)}>
          <Icon name="close" size={18} />
          {s.edit.cancel}
        </button>
      </div>
      <ScreenHeading name={s.edit.title} />
      {message !== undefined && (
        <p role="alert" className={noteClass}>
          {message}
        </p>
      )}
      <FoodEditFields
        values={values}
        errors={errors}
        change={(next: Partial<FoodEditValues>) => setValues({ ...values, ...next })}
        fromGuide={fromGuide}
      />
      {unused ? (
        <button type="button" className={buttonClass('text')} onClick={() => void remove()}>
          {s.edit.deleteFood}
        </button>
      ) : (
        food.hiddenAt === undefined && (
          <button type="button" className={buttonClass('text')} onClick={() => void hide()}>
            {s.edit.hide}
          </button>
        )
      )}
      <StickySaveBar label={s.edit.save} onSave={() => void save()} />
    </div>
  );
}
