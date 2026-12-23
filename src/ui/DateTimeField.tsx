import { TZDate } from '@date-fns/tz';
import { useId, useState } from 'react';
import { uiStrings } from './strings';
import { chipClass, fieldClass, labelClass, metaClass } from './classes';

export interface DateTimeFieldProps {
  label: string;
  value: Date;
  onChange(value: Date): void;
  /** Current time from the injected clock (ui/ never reads the clock itself). */
  now: Date;
  /** IANA zone the entry is shown in. */
  timeZone: string;
  locale?: string;
  /** Show the clock time after "Now" ("Now · 12:40 PM", spec 004 AC1). */
  withTime?: boolean;
}

const MINUTE = 60_000;

function dayKey(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

/** The calendar day before `key` (`YYYY-MM-DD`) — calendar arithmetic, so 23/25-hour DST days don't matter. */
function previousDayKey(key: string): string {
  const [year = 0, month = 1, day = 1] = key.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day - 1)).toISOString().slice(0, 10);
}

/** Relative label: "Now", "Today 12:40 PM", "Yesterday 7:10 PM", else "Oct 18, 7:10 PM" (UX §3.5). */
export function relativeDateTimeLabel(value: Date, now: Date, timeZone: string, locale = 'en-US'): string {
  if (Math.abs(now.getTime() - value.getTime()) < MINUTE) return uiStrings.dateTime.now;
  const time = new Intl.DateTimeFormat(locale, { timeZone, hour: 'numeric', minute: '2-digit' }).format(value);
  const today = dayKey(now, timeZone);
  const valueDay = dayKey(value, timeZone);
  if (valueDay === today) return `${uiStrings.dateTime.today} ${time}`;
  if (valueDay === previousDayKey(today)) return `${uiStrings.dateTime.yesterday} ${time}`;
  const date = new Intl.DateTimeFormat(locale, { timeZone, month: 'short', day: 'numeric' }).format(value);
  return `${date}, ${time}`;
}

/** `YYYY-MM-DDTHH:mm` of `value` in `timeZone` (for the native datetime-local input). */
function toLocalInput(value: Date, timeZone: string): string {
  const zoned = new TZDate(value.getTime(), timeZone);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${zoned.getFullYear()}-${pad(zoned.getMonth() + 1)}-${pad(zoned.getDate())}T${pad(zoned.getHours())}:${pad(zoned.getMinutes())}`;
}

function fromLocalInput(input: string, timeZone: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(input);
  if (!match) return undefined;
  const [, y, mo, d, h, mi] = match.map(Number) as [number, number, number, number, number, number];
  return new Date(new TZDate(y, mo - 1, d, h, mi, timeZone).getTime());
}

/** Date/time with a relative label, quick chips and a native picker behind "Earlier…" (UX §3.5). */
export function DateTimeField({ label, value, onChange, now, timeZone, locale, withTime = false }: DateTimeFieldProps) {
  const inputId = useId();
  const labelId = useId();
  const relative = relativeDateTimeLabel(value, now, timeZone, locale);
  const clockTime = new Intl.DateTimeFormat(locale ?? 'en-US', { timeZone, hour: 'numeric', minute: '2-digit' }).format(
    value,
  );
  const shown = withTime && relative === uiStrings.dateTime.now ? `${relative} · ${clockTime}` : relative;
  const [picking, setPicking] = useState(false);
  // The chip stays marked while the value is the one it set.
  const [chosen, setChosen] = useState<{ offset: number; time: number }>();
  const activeOffset =
    relative === uiStrings.dateTime.now
      ? 0
      : chosen?.time === value.getTime() && chosen.offset > 0
        ? chosen.offset
        : undefined;
  const earlier = activeOffset === undefined;
  const chips = [
    { label: uiStrings.dateTime.now, name: uiStrings.dateTime.now, offset: 0 },
    { label: uiStrings.dateTime.minutesAgo30Short, name: uiStrings.dateTime.minutesAgo30, offset: 30 * MINUTE },
    { label: uiStrings.dateTime.hourAgo1Short, name: uiStrings.dateTime.hourAgo1, offset: 60 * MINUTE },
  ];
  return (
    <div role="group" aria-labelledby={labelId}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span id={labelId} className={labelClass}>
          {label}
        </span>
        <p className={metaClass}>{shown}</p>
      </div>
      <div className="c-segments mt-2">
        {chips.map((chip) => {
          const active = chip.offset === activeOffset;
          return (
            <button
              key={chip.name}
              type="button"
              className={chipClass(active)}
              aria-label={chip.name}
              aria-pressed={active}
              onClick={() => {
                const next = new Date(now.getTime() - chip.offset);
                setChosen({ offset: chip.offset, time: next.getTime() });
                setPicking(false);
                onChange(next);
              }}
            >
              {active && <span aria-hidden="true">✓</span>}
              {chip.label}
            </button>
          );
        })}
        <button
          type="button"
          className={chipClass(earlier)}
          aria-label={uiStrings.dateTime.earlier}
          aria-pressed={earlier}
          aria-expanded={picking}
          onClick={() => setPicking(!picking)}
        >
          {earlier && <span aria-hidden="true">✓</span>}
          {earlier ? uiStrings.dateTime.earlierShort : uiStrings.dateTime.earlier}
        </button>
      </div>
      {picking && (
        <div className="mt-3 flex flex-col gap-2">
          <label htmlFor={inputId} className={labelClass}>
            {uiStrings.dateTime.pickLabel}
          </label>
          <input
            id={inputId}
            type="datetime-local"
            className={fieldClass}
            value={toLocalInput(value, timeZone)}
            onChange={(event) => {
              const next = fromLocalInput(event.target.value, timeZone);
              if (next) onChange(next);
            }}
          />
        </div>
      )}
    </div>
  );
}
