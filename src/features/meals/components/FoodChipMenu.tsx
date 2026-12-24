// Chip ⋯ menu (spec 004 AC29, AC30; UX §3.5): Add to / Remove from favorites, Hide from recents.
import { useState } from 'react';
import { useServices } from '../../../app/providers';
import type { Food } from '../../../domain/schemas/food';
import { Sheet } from '../../../ui/Sheet';
import { mealStrings as s } from '../strings';
import { buttonClass, chipClass } from '../../../ui/classes';
import { Icon } from '../../../ui/Icon';

export function FoodChipMenu({ food }: { food: Food }) {
  const { services } = useServices();
  const [open, setOpen] = useState(false);
  const act = (fn: () => Promise<unknown>) => {
    setOpen(false);
    // Failures leave the chip unchanged; nothing is logged.
    fn().catch(() => undefined);
  };
  return (
    <>
      <button
        type="button"
        className={`${chipClass()} rounded-s-none border-s-0 px-0`}
        aria-label={s.add.chipMenu(food.name)}
        onClick={() => setOpen(true)}
      >
        <Icon name="more" />
      </button>
      <Sheet open={open} title={food.name} closeLabel={s.add.close} onClose={() => setOpen(false)}>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            className={buttonClass('secondary')}
            onClick={() => act(() => services.foods.setFavorite(food.id, !food.isFavorite))}
          >
            {food.isFavorite ? s.add.removeFavorite : s.add.addFavorite}
          </button>
          <button
            type="button"
            className={buttonClass('secondary')}
            onClick={() => act(() => services.foods.hide(food.id))}
          >
            {s.add.hide}
          </button>
        </div>
      </Sheet>
    </>
  );
}
