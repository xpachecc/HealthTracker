// Sleep section (spec 006 AC8, AC9, B8): hours stepper (step 0.5; typed values to 0.25; 0–24) with a "Same as last
// (7.5 h)" chip that copies `sleepHours` from the most recent earlier date within the previous 7 days (hidden when
// there is none); quality chips Poor · Fair · Good · Very good → 1–4, tap the selected chip again to clear.
import { useLiveQuery } from 'dexie-react-hooks';
import { useServices } from '../../../../app/providers';
import { isValidSleepHours } from '../../../../domain/daily-health/field-rules';
import { SAME_AS_LAST_LOOKBACK_DAYS, sameAsLastSleep } from '../../../../domain/daily-health/same-as-last';
import type { LocalDateString } from '../../../../domain/schemas/common';
import { DAILY_HEALTH_LIMITS } from '../../../../domain/schemas/daily-health';
import type { CheckInSection, CheckInSectionProps } from '../../components/check-in-section';
import { NumberStepper } from '../../components/NumberStepper';
import { ToggleChips } from '../../components/ToggleChips';
import { dailyHealthStrings as s } from '../../strings';
import { chipClass, labelClass } from '../../../../ui/classes';

const QUALITY_OPTIONS = ([1, 2, 3, 4] as const).map((value) => ({ value, label: s.sleepQuality[value] }));

function daysBefore(date: LocalDateString, days: number): LocalDateString {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day - days)).toISOString().slice(0, 10);
}

function useSameAsLast(date: LocalDateString) {
  const { repos } = useServices();
  return useLiveQuery(async () => {
    const rows = await repos.dailyHealth.listBetween(daysBefore(date, SAME_AS_LAST_LOOKBACK_DAYS), daysBefore(date, 1));
    return sameAsLastSleep(rows, date) ?? null;
  }, [repos, date]);
}

export function SleepSection({ date, values, set }: CheckInSectionProps) {
  const last = useSameAsLast(date);
  return (
    <>
      <NumberStepper
        label={s.sleep.hours}
        value={values.sleepHours}
        onChange={(sleepHours) => set({ sleepHours })}
        min={0}
        max={DAILY_HEALTH_LIMITS.sleepHoursMax}
        step={0.5}
        unit={s.sleep.hoursUnit}
        typed={{ isValid: isValidSleepHours }}
      />
      {last !== undefined && last !== null && (
        <button type="button" className={chipClass()} onClick={() => set({ sleepHours: last.sleepHours })}>
          {s.sleep.sameAsLast(String(last.sleepHours))}
        </button>
      )}
      <span className={labelClass}>{s.sleep.quality}</span>
      <ToggleChips
        label={s.sleep.quality}
        options={QUALITY_OPTIONS}
        value={values.sleepQuality as 1 | 2 | 3 | 4 | undefined}
        onChange={(sleepQuality) => set({ sleepQuality })}
      />
    </>
  );
}

export const sleepSection: CheckInSection = {
  heading: s.sleep.heading,
  Component: SleepSection,
  summary: (values) => {
    const parts: string[] = [];
    if (values.sleepHours !== undefined) parts.push(s.sleep.hoursSummary(String(values.sleepHours)));
    const quality = values.sleepQuality as 1 | 2 | 3 | 4 | undefined;
    if (quality !== undefined) parts.push(s.sleepQuality[quality]);
    return parts.length === 0 ? undefined : parts.join(' · ');
  },
};
