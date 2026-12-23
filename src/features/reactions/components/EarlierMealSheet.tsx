// "Earlier meal…" picker (spec 005 AC4, B2): live meals with `eatenAt < observedAt − W`, grouped by local day, newest
// first, with a native date jump and no age limit (paged by day); multi-select adds them to the selection (shown
// "outside the usual window"). "+ Log that meal" opens the meal form and comes back with the new meal selected.
import { useEffect, useState } from 'react';
import { useServices } from '../../../app/providers';
import type { Meal } from '../../../domain/schemas/meal';
import type { EarlierMealsPage } from '../../../repositories/types';
import { Sheet } from '../../../ui/Sheet';
import { mealStrings } from '../../meals';
import { reactionStrings as s } from '../strings';
import { dayHeading, endOfLocalDate } from './earlier-meals';
import { buttonClass, cardClass, fieldGroupClass, labelClass, listClass, metaClass } from '../../../ui/classes';

const DAYS_PER_PAGE = 7;

export interface EarlierMealSheetProps {
  open: boolean;
  /** Upper bound (exclusive): `observedAt − W`. */
  before: string;
  onAdd(mealIds: string[]): void;
  onLogMeal(): void;
  onClose(): void;
}

export function EarlierMealSheet({ open, before, onAdd, onLogMeal, onClose }: EarlierMealSheetProps) {
  const { repos, clock, env } = useServices();
  const [days, setDays] = useState<EarlierMealsPage['days']>([]);
  const [next, setNext] = useState<string | undefined>(undefined);
  const [from, setFrom] = useState(before);
  const [picked, setPicked] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void repos.meals.listEarlierByDay(from, DAYS_PER_PAGE).then((page) => {
      if (!active) return;
      setDays(page.days);
      setNext(page.nextBefore);
    });
    return () => {
      active = false;
    };
  }, [open, from, repos.meals]);

  const more = async () => {
    if (next === undefined) return;
    const page = await repos.meals.listEarlierByDay(next, DAYS_PER_PAGE);
    setDays((current) => [...current, ...page.days]);
    setNext(page.nextBefore);
  };
  const jump = (date: string) => {
    if (date === '') return;
    const end = endOfLocalDate(date, clock.tz());
    setFrom(end < before ? end : before);
  };
  const toggle = (id: string) =>
    setPicked((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]));
  const time = (eatenAt: string, tz: string) =>
    new Intl.DateTimeFormat(env.locale, { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(new Date(eatenAt));

  return (
    <Sheet open={open} title={s.earlier.title} closeLabel={s.earlier.close} onClose={onClose}>
      <label className={fieldGroupClass}>
        <span className={labelClass}>{s.earlier.jumpLabel}</span>
        <input type="date" onChange={(event) => jump(event.target.value)} />
      </label>
      {days.length === 0 && <p className={metaClass}>{s.earlier.none}</p>}
      {days.map((day) => (
        <section key={day.localDate} aria-label={dayHeading(day.localDate, env.locale)}>
          <h3 className={labelClass}>{dayHeading(day.localDate, env.locale)}</h3>
          <ul className={listClass}>
            {day.meals.map((meal) => (
              <EarlierMealRow
                key={meal.id}
                meal={meal}
                title={s.earlier.row(mealStrings.mealType[meal.mealType], time(meal.eatenAt, meal.tz))}
                checked={picked.includes(meal.id)}
                onToggle={() => toggle(meal.id)}
              />
            ))}
          </ul>
        </section>
      ))}
      {next !== undefined && (
        <button type="button" className={buttonClass('text')} onClick={() => void more()}>
          {s.earlier.showMore}
        </button>
      )}
      <button type="button" className={buttonClass('text')} onClick={onLogMeal}>
        {s.earlier.logThatMeal}
      </button>
      <button type="button" className={buttonClass('primary')} onClick={() => onAdd(picked)}>
        {s.earlier.add(picked.length)}
      </button>
    </Sheet>
  );
}

function EarlierMealRow({
  meal,
  title,
  checked,
  onToggle,
}: {
  meal: Meal;
  title: string;
  checked: boolean;
  onToggle(): void;
}) {
  return (
    <li className="min-w-0">
      <label className={`${cardClass} grid cursor-pointer grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1`}>
        <input type="checkbox" checked={checked} onChange={onToggle} />
        <span className="font-semibold">{title}</span>
        <span className={`${metaClass} col-start-2`}>{meal.items.map((item) => item.foodName).join(', ')}</span>
      </label>
    </li>
  );
}
