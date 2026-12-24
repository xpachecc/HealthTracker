// One meal on the Today timeline (spec 004 AC4, AC26; UX §3.5 EntryCard): time, type, items, "ⓘ N notes", and a ⋯
// menu with Edit · Log again · Delete. The whole card opens the meal detail.
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useEnabledModules, useServices } from '../../../app/providers';
import type { Meal } from '../../../domain/schemas/meal';
import { Sheet } from '../../../ui/Sheet';
import { mealStrings as s } from '../strings';
import { formatAmount } from './format';
import { buttonClass, entryLinkClass, iconButtonClass, metaClass, rowClass, tileClass } from '../../../ui/classes';
import { Icon } from '../../../ui/Icon';

export const itemsLine = (meal: Meal) =>
  meal.items.map((item) => `${item.foodName} ${formatAmount(item.quantity, item.unit)}`).join(' · ');

export function mealTime(meal: Meal, locale: string): string {
  return new Intl.DateTimeFormat(locale, { timeZone: meal.tz, hour: 'numeric', minute: '2-digit' }).format(
    new Date(meal.eatenAt),
  );
}

export function MealTimelineRow({ meal, onDelete }: { meal: Meal; onDelete(meal: Meal): void }) {
  const { repos, env } = useServices();
  const navigate = useNavigate();
  const [menu, setMenu] = useState(false);
  // Entries other modules add to the ⋯ menu (spec 005: "Log symptom after this").
  const extraItems = useEnabledModules()
    .flatMap((module) => module.mealMenuItems ?? [])
    .sort((a, b) => a.order - b.order);
  const notes = useLiveQuery(async () => (await repos.alerts.listForMeal(meal)).length, [repos.alerts, meal]) ?? 0;
  const type = s.mealType[meal.mealType];
  return (
    <li className={rowClass}>
      <span className={tileClass}>
        <Icon name="meal" size={20} />
      </span>
      <Link to={`/log/meal/${meal.id}`} className={entryLinkClass}>
        <span data-slot="entry-title" className="font-semibold">
          {mealTime(meal, env.locale)} · {type}
        </span>
        <span>{itemsLine(meal)}</span>
        {notes > 0 && <span className={metaClass}>{s.today.noteCount(notes)}</span>}
      </Link>
      <button
        type="button"
        className={`${iconButtonClass} relative z-1`}
        aria-label={s.today.actions(type)}
        onClick={() => setMenu(true)}
      >
        <Icon name="more" />
      </button>
      <Sheet open={menu} title={type} closeLabel={s.item.close} onClose={() => setMenu(false)}>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            className={buttonClass('secondary')}
            onClick={() => navigate(`/log/meal/${meal.id}/edit`)}
          >
            {s.today.edit}
          </button>
          <button
            type="button"
            className={buttonClass('secondary')}
            onClick={() => navigate(`/log/meal/new?repeat=${meal.id}`)}
          >
            {s.today.logAgain}
          </button>
          {extraItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={buttonClass('secondary')}
              onClick={() => navigate(item.path(meal.id))}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            className={buttonClass('text')}
            onClick={() => {
              setMenu(false);
              onDelete(meal);
            }}
          >
            {s.today.delete}
          </button>
        </div>
      </Sheet>
    </li>
  );
}
