// Unit usage counts for the unit chips (spec 004 §B4): per food and across all live items.
import { useLiveQuery } from 'dexie-react-hooks';
import { useServices } from '../../../app/providers';
import type { UnitUsage } from '../../../domain/meals/unit-chips';
import type { QuantityUnit } from '../../../domain/reference/units';

export interface UnitUsageIndex {
  global: UnitUsage;
  byFood: ReadonlyMap<string, UnitUsage>;
}

const EMPTY: UnitUsageIndex = { global: {}, byFood: new Map() };

export function useUnitUsage(): UnitUsageIndex {
  const { repos } = useServices();
  return (
    useLiveQuery(async () => {
      const global: Partial<Record<QuantityUnit, number>> = {};
      const byFood = new Map<string, Partial<Record<QuantityUnit, number>>>();
      for (const meal of await repos.meals.all()) {
        for (const item of meal.items) {
          global[item.unit] = (global[item.unit] ?? 0) + 1;
          const forFood = byFood.get(item.foodId) ?? {};
          forFood[item.unit] = (forFood[item.unit] ?? 0) + 1;
          byFood.set(item.foodId, forFood);
        }
      }
      return { global, byFood };
    }, [repos.meals]) ?? EMPTY
  );
}
