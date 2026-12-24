// Today tally tiles (spec 004 AC41–AC43; UX §6.2): meal count and fluids, neutral counts only (no targets).
import { useState } from 'react';
import { Icon, type IconName } from '../../../ui/Icon';
import { Sheet } from '../../../ui/Sheet';
import { useToday } from '../../_shared';
import { useSettings } from '../../settings';
import { useDailyAggregate } from '../hooks/useDailyAggregate';
import { mealStrings as s } from '../strings';
import { FluidsList } from './FluidsList';
import { formatFluid } from './fluid-format';
import { labelClass, metaClass } from '../../../ui/classes';

export function MealTallyTiles() {
  const today = useToday();
  const day = useDailyAggregate(today);
  const settings = useSettings();
  const [showFluids, setShowFluids] = useState(false);
  if (day === undefined) return null;
  const unit = settings?.units.fluid ?? 'ml';
  const { aggregate } = day;
  return (
    <>
      <div className="c-list c-tallies">
        <div role="group" aria-label={s.today.mealsTile}>
          <TileLabel icon="meal">{s.today.mealsTile}</TileLabel>
          <span className="text-numeral">{aggregate.mealsCount}</span>
          <span className={metaClass}>{s.today.mealsMeta}</span>
        </div>
        <button type="button" className="hover:bg-secondary" aria-haspopup="dialog" onClick={() => setShowFluids(true)}>
          <TileLabel icon="fluid">{s.today.fluidsTile}</TileLabel>
          <span className="text-numeral">{formatFluid(aggregate.fluidMl, unit)}</span>
          <span className={metaClass}>{s.today.fluidsMeta(aggregate.fluidContributingItems)}</span>
        </button>
      </div>
      <Sheet
        open={showFluids}
        title={s.today.fluidsTitle}
        closeLabel={s.item.close}
        onClose={() => setShowFluids(false)}
      >
        <FluidsList meals={day.meals} unit={unit} />
      </Sheet>
    </>
  );
}

function TileLabel({ icon, children }: { icon: IconName; children: string }) {
  return (
    <span className={`${labelClass} flex items-center gap-2`}>
      <span className="flex text-primary">
        <Icon name={icon} size={20} />
      </span>
      {children}
    </span>
  );
}
