// Today tally tiles (spec 004 AC41–AC43; UX §6.2): meal count and fluids, neutral counts only (no targets).
import { useState } from 'react';
import { Sheet } from '../../../ui/Sheet';
import { useToday } from '../../_shared';
import { useSettings } from '../../settings';
import { useDailyAggregate } from '../hooks/useDailyAggregate';
import { mealStrings as s } from '../strings';
import { FluidsList } from './FluidsList';
import { formatFluid } from './fluid-format';

export function MealTallyTiles() {
  const today = useToday();
  const day = useDailyAggregate(today);
  const settings = useSettings();
  const [showFluids, setShowFluids] = useState(false);
  if (day === undefined) return null;
  const unit = settings?.units.fluid ?? 'ml';
  const { aggregate } = day;
  return (
    <div className="meal-tiles">
      <div className="meal-tile" role="group" aria-label={s.today.mealsTile}>
        <span className="t-label">{s.today.mealsTile}</span>
        <span className="meal-tile__value">{aggregate.mealsCount}</span>
        <span className="t-meta">{s.today.mealsMeta}</span>
      </div>
      <button type="button" className="meal-tile" aria-haspopup="dialog" onClick={() => setShowFluids(true)}>
        <span className="t-label">{s.today.fluidsTile}</span>
        <span className="meal-tile__value">{formatFluid(aggregate.fluidMl, unit)}</span>
        <span className="t-meta">{s.today.fluidsMeta(aggregate.fluidContributingItems)}</span>
      </button>
      <Sheet
        open={showFluids}
        title={s.today.fluidsTitle}
        closeLabel={s.item.close}
        onClose={() => setShowFluids(false)}
      >
        <FluidsList meals={day.meals} unit={unit} />
      </Sheet>
    </div>
  );
}
