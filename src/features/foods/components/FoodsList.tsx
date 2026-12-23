// `/progress/foods` (spec 004 AC32, spec 012; UX §6.11): filter chips, sort, "Show hidden foods", "Include built-in
// foods"; each row shows "Eaten N · symptoms after M" and the observation caveat shows when any M > 0.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useServices } from '../../../app/providers';
import { ProgressFrame } from '../../../app/shell/ProgressScreen';
import type { FoodSummary } from '../../../domain/correlation/food-summary';
import { TOLERANCES, type Food } from '../../../domain/schemas/food';
import { EmptyState } from '../../../ui/EmptyState';
import { summaryOf, useFoodsList, type FoodFilter, type FoodSort } from '../hooks/useFoodsList';
import { foodStrings as s } from '../strings';
import { FoodUndoSnackbar } from './FoodUndoSnackbar';
import { ToleranceBadge } from './ToleranceBadge';
import { selectClass } from '../../../ui/classes';

const SORTS: FoodSort[] = ['recent', 'most', 'az', 'status', 'symptoms'];
const FILTERS: FoodFilter[] = ['all', ...TOLERANCES];

export function FoodsList() {
  const [filter, setFilter] = useState<FoodFilter>('all');
  const [sort, setSort] = useState<FoodSort>('recent');
  const [showHidden, setShowHidden] = useState(false);
  const [includeBuiltIn, setIncludeBuiltIn] = useState(false);
  const data = useFoodsList({ filter, sort, showHidden, includeBuiltIn });
  const foods = data?.foods;
  return (
    <ProgressFrame segmentId="foods">
      <div className="ui-chip-row" role="group" aria-label={s.list.filter}>
        {FILTERS.map((value) => (
          <button
            key={value}
            type="button"
            className={`ui-chip${value === filter ? ' ui-chip--selected' : ''}`}
            aria-pressed={value === filter}
            onClick={() => setFilter(value)}
          >
            {value === 'all' ? s.list.all : s.tolerance.label[value]}
          </button>
        ))}
      </div>
      <label className="food-sort">
        <span className="t-label">{s.list.sort}</span>
        <select
          className={selectClass}
          value={sort}
          onChange={(e) => setSort(SORTS.find((v) => v === e.target.value) ?? sort)}
        >
          {SORTS.map((value) => (
            <option key={value} value={value}>
              {s.list.sorts[value]}
            </option>
          ))}
        </select>
      </label>
      <label className="meal-item__check">
        <input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} />
        {s.list.showHidden}
      </label>
      <label className="meal-item__check">
        <input type="checkbox" checked={includeBuiltIn} onChange={(e) => setIncludeBuiltIn(e.target.checked)} />
        {s.list.includeBuiltIn}
      </label>
      {foods !== undefined && foods.length === 0 && (
        <EmptyState message={filter === 'all' ? s.list.empty : s.list.noMatch} />
      )}
      {foods !== undefined && foods.length > 0 && (
        <ul className="meal-entries" aria-label={s.list.listLabel}>
          {foods.map((food) => (
            <FoodRow key={food.id} food={food} summary={summaryOf(data?.summary ?? new Map(), food.id)} />
          ))}
        </ul>
      )}
      {data?.anySymptomsAfter === true && (
        <p className="t-meta food-caveat">
          <span aria-hidden="true">ⓘ </span>
          {s.evidence.caveat}
        </p>
      )}
      <FoodUndoSnackbar />
    </ProgressFrame>
  );
}

function FoodRow({ food, summary }: { food: Food; summary: FoodSummary }) {
  const { env, clock } = useServices();
  const last =
    food.lastUsedAt === undefined
      ? undefined
      : new Intl.DateTimeFormat(env.locale, { timeZone: clock.tz(), month: 'short', day: 'numeric' }).format(
          new Date(food.lastUsedAt),
        );
  return (
    <li>
      <Link to={`/progress/foods/${food.id}`} className="meal-entry__card">
        <span className="food-row__head">
          <span className="meal-entry__title">
            {food.brand === undefined ? food.name : `${food.name} · ${food.brand}`}
          </span>
          <ToleranceBadge tolerance={food.tolerance} />
        </span>
        <span className="t-meta">
          {s.list.summary(summary.n, summary.m)}
          {summary.n > 0 && summary.n < 3 && ` · ${s.list.tooFew}`}
        </span>
        {(last !== undefined || food.hiddenAt !== undefined) && (
          <span className="t-meta">
            {[
              last === undefined ? undefined : s.list.lastEaten(last),
              food.hiddenAt === undefined ? undefined : s.list.hidden,
            ]
              .filter((part) => part !== undefined)
              .join(' · ')}
          </span>
        )}
      </Link>
    </li>
  );
}
