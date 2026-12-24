// Fluids section (spec 006 AC18–AC20, B6): the auto-sum of the day's fluid items (`fluidAutoMl`, spec 004 B11) as
// "900 ml from 5 drinks [Edit]" — nothing stored; Edit sets `fluidMlOverride` ("1,200 ml · edited (auto: 900 ml)
// [Reset to auto]"); items without a volume are listed as "1 item not counted (no volume)". Shown in the user's fluid
// unit, rounded to 10 ml / 0.5 fl oz for display only.
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useServices } from '../../../app/providers';
import { displayFlOz, displayMl, fluidAutoMl } from '../../../domain/aggregates/daily-aggregates';
import type { FluidDisplayUnit } from '../../../domain/reference/units';
import type { LocalDateString } from '../../../domain/schemas/common';
import { useSettings } from '../../settings';
import type { CheckInSection, CheckInSectionProps } from '../components/check-in-section';
import { FluidOverride } from '../components/FluidOverride';
import { dailyHealthStrings as s } from '../strings';
import { buttonClass, metaClass } from '../../../ui/classes';

/** "1,200 ml" / "40.5 fl oz" (display rounding only). */
export function formatFluidAmount(ml: number, unit: FluidDisplayUnit, locale = 'en-US'): string {
  const value = unit === 'fl_oz' ? displayFlOz(ml) : displayMl(ml);
  return `${new Intl.NumberFormat(locale).format(value)} ${s.fluids.units[unit]}`;
}

function useAutoFluids(date: LocalDateString) {
  const { repos } = useServices();
  return useLiveQuery(async () => fluidAutoMl(await repos.meals.listByLocalDate(date), date), [repos, date]);
}

export function FluidsSection({ date, values, set }: CheckInSectionProps) {
  const { env } = useServices();
  const settings = useSettings();
  const auto = useAutoFluids(date);
  const [editing, setEditing] = useState(false);
  if (auto === undefined || settings === undefined) return null;
  const unit = settings.units.fluid;
  const format = (ml: number) => formatFluidAmount(ml, unit, env.locale);
  const override = values.fluidMlOverride;
  const notCounted = auto.notCountedItems.length;

  return (
    <>
      {editing ? (
        <FluidOverride
          unit={unit}
          initialMl={override ?? auto.ml}
          onSave={(fluidMlOverride) => {
            set({ fluidMlOverride });
            setEditing(false);
          }}
          onCancel={() => setEditing(false)}
        />
      ) : override === undefined ? (
        <p className="flex flex-wrap items-center justify-between gap-x-2">
          <span>{s.fluids.auto(format(auto.ml), auto.contributingItems)}</span>
          <button type="button" className={`${buttonClass('text')} me-[-13px]`} onClick={() => setEditing(true)}>
            {s.fluids.edit}
          </button>
        </p>
      ) : (
        <p className="flex flex-wrap items-center justify-between gap-x-2">
          <span>{s.fluids.edited(format(override), format(auto.ml))}</span>
          <button
            type="button"
            className={`${buttonClass('text')} me-[-13px]`}
            onClick={() => set({ fluidMlOverride: undefined })}
          >
            {s.fluids.reset}
          </button>
        </p>
      )}
      {notCounted > 0 && <p className={metaClass}>{s.fluids.notCounted(notCounted)}</p>}
    </>
  );
}

export const fluidsSection: CheckInSection = {
  heading: s.fluids.heading,
  Component: FluidsSection,
  summary: (values, context) =>
    values.fluidMlOverride === undefined
      ? undefined
      : s.fluids.editedSummary(formatFluidAmount(values.fluidMlOverride, context.fluidUnit)),
};
