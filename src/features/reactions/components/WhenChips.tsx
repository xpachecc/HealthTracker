// "When" (spec 005 AC1): Now · 30 min ago · 1 h ago · Earlier… (native picker), defaulting to Now — the shared
// DateTimeField (UX §3.5) with the reaction label.
import { useServices } from '../../../app/providers';
import { cardClass } from '../../../ui/classes';
import { DateTimeField } from '../../../ui/DateTimeField';
import { reactionStrings as s } from '../strings';

export function WhenChips({ observedAt, onChange }: { observedAt: string; onChange(value: string): void }) {
  const { clock, env } = useServices();
  return (
    <div className={cardClass}>
      <DateTimeField
        label={s.form.whenLabel}
        value={new Date(observedAt)}
        onChange={(value) => onChange(value.toISOString())}
        now={clock.now()}
        timeZone={clock.tz()}
        locale={env.locale}
        withTime
      />
    </div>
  );
}
