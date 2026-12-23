// Feelings section (spec 006 AC2, AC4): five ScalePickers — Overall, Energy, Pain, Mood, Appetite — unset by default,
// never prefilled, with anchors (positive scales "0 Very low … 10 Very good", pain "0 No pain … 10 Worst imaginable");
// Clear sets the field back to unset (`undefined`).
import { ScalePicker } from '../../../ui/ScalePicker';
import { dailyHealthStrings as s } from '../strings';
import type { CheckInSection, CheckInSectionProps } from './check-in-section';

const SCALES = ['overall', 'energy', 'pain', 'mood', 'appetite'] as const;

export function FeelingsSection({ values, set }: CheckInSectionProps) {
  return (
    <>
      {SCALES.map((key) => (
        <ScalePicker
          key={key}
          label={s.feelings[key]}
          polarity={key === 'pain' ? 'symptom' : 'positive'}
          anchors={key === 'pain' ? s.anchors.pain : s.anchors.positive}
          value={values[key]}
          onChange={(value) => set({ [key]: value })}
        />
      ))}
    </>
  );
}

export const feelingsSection: CheckInSection = {
  heading: s.feelings.heading,
  Component: FeelingsSection,
  fullWidth: true,
  summary: (values) => {
    const parts = SCALES.filter((key) => values[key] !== undefined).map((key) => `${s.feelings[key]} ${values[key]}`);
    return parts.length === 0 ? undefined : parts.join(' · ');
  },
};
