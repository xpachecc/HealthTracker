// Today's fluid items (spec 004 AC42; UX §6.2 "Tap Fluids → list of today's fluid items").
import { itemFluidMl } from '../../../domain/aggregates/daily-aggregates';
import type { Meal } from '../../../domain/schemas/meal';
import { mealStrings as s } from '../strings';
import { formatAmount } from './format';
import { formatFluid, type FluidUnit } from './fluid-format';
import { listClass, metaClass } from '../../../ui/classes';

export function FluidsList({ meals, unit }: { meals: Meal[]; unit: FluidUnit }) {
  const rows = meals.flatMap((meal) =>
    meal.items.filter((item) => item.isFluid).map((item) => ({ meal, item, fluid: itemFluidMl(item) })),
  );
  if (rows.length === 0) return <p>{s.today.noFluids}</p>;
  return (
    <ul className={listClass}>
      {rows.map(({ meal, item, fluid }) => (
        <li key={`${meal.id}:${item.id}`} className="flex justify-between gap-2">
          <span>
            {item.foodName} · {formatAmount(item.quantity, item.unit)}
          </span>
          <span className={metaClass}>{fluid.notCounted ? s.today.notCounted : formatFluid(fluid.ml, unit)}</span>
        </li>
      ))}
    </ul>
  );
}
