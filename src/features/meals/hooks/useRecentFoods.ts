// Recent and favorite foods for the meal form (spec 004 AC9, AC28–AC30).
import { useLiveQuery } from 'dexie-react-hooks';
import { useServices } from '../../../app/providers';
import type { Food } from '../../../domain/schemas/food';

export const RECENT_LIMIT = 12;

export interface RecentFoods {
  /** Up to 12 live, non-hidden foods by `lastUsedAt` desc; drink mode keeps only `isFluidDefault` foods. */
  recent: Food[];
  /** Live, non-hidden favorites, A–Z. */
  favorites: Food[];
  loaded: boolean;
}

export function useRecentFoods({ drinkMode }: { drinkMode: boolean }): RecentFoods {
  const { repos } = useServices();
  const data = useLiveQuery(async () => {
    // Drink mode filters after the index read, so read every used food then keep the first 12 fluids.
    const used = await repos.foods.listRecent(drinkMode ? Number.MAX_SAFE_INTEGER : RECENT_LIMIT);
    const recent = (drinkMode ? used.filter((food) => food.isFluidDefault) : used).slice(0, RECENT_LIMIT);
    const favorites = (await repos.foods.listFavorites()).sort((a, b) => a.name.localeCompare(b.name));
    return { recent, favorites };
  }, [repos.foods, drinkMode]);
  return { recent: data?.recent ?? [], favorites: data?.favorites ?? [], loaded: data !== undefined };
}
