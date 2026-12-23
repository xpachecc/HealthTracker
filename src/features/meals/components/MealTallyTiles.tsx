// Today tally tiles (spec 004 AC41–AC43; UX §6.2): meal count and fluids, neutral counts only (no targets).
import { useState } from 'react';
import { Sheet } from '../../../ui/Sheet';
import { useToday } from '../../_shared';
import { useSettings } from '../../settings';
import { useDailyAggregate } from '../hooks/useDailyAggregate';
import { mealStrings as s } from '../strings';
import { FluidsList } from './FluidsList';
import { formatFluid } from './fluid-format';
import { cardClass, labelClass, metaClass } from '../../../ui/classes';

export function MealTallyTiles() {
  const today = useToday();
  const day = useDailyAggregate(today);
  const settings = useSettings();
  const [showFluids, setShowFluids] = useState(false);
  if (day === undefined) return null;
  const unit = settings?.units.fluid ?? 'ml';
  const { aggregate } = day;
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-3">
      <div className={`${cardClass} flex flex-col items-start gap-1 text-start`} role="group" aria-label={s.today.mealsTile}>
        <span className={labelClass}>{s.today.mealsTile}</span>
        <span className="text-numeral">{aggregate.mealsCount}</span>
        <span className={metaClass}>{s.today.mealsMeta}</span>
      </div>
      <button type="button" className={`${cardClass} flex flex-col items-start gap-1 text-start`} aria-haspopup="dialog" onClick={() => setShowFluids(true)}>
        <span className={labelClass}>{s.today.fluidsTile}</span>
        <span className="text-numeral">{formatFluid(aggregate.fluidMl, unit)}</span>
        <span className={metaClass}>{s.today.fluidsMeta(aggregate.fluidContributingItems)}</span>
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
