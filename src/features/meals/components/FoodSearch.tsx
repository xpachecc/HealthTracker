// "Search or add a food" (spec 004 §B6, AC5, AC7; UX §3.5). The text lives in component state only.
import { useId, useState } from 'react';
import type { Food } from '../../../domain/schemas/food';
import { useFoodSearch } from '../hooks/useFoodSearch';
import { mealStrings as s } from '../strings';
import { Icon } from '../../../ui/Icon';
import { fieldClass, fieldGroupClass, labelClass, resultRowClass } from '../../../ui/classes';

export interface FoodSearchProps {
  disabled: boolean;
  onPick(food: Food): void;
  onAddNew(name: string): void;
}

export function FoodSearch({ disabled, onPick, onAddNew }: FoodSearchProps) {
  const inputId = useId();
  const [text, setText] = useState('');
  const { results, showAddRow } = useFoodSearch(text);
  const done = () => setText('');
  return (
    <div className={fieldGroupClass}>
      <label htmlFor={inputId} className={labelClass}>
        {s.add.searchLabel}
      </label>
      <div className="relative">
        <span className="pointer-events-none absolute inset-y-0 start-3.5 flex items-center text-muted-foreground">
          <Icon name="search" size={20} />
        </span>
        <input
          id={inputId}
          className={`${fieldClass} ps-11`}
          type="search"
          autoComplete="off"
          value={text}
          disabled={disabled}
          onChange={(event) => setText(event.target.value)}
        />
      </div>
      {text.trim() !== '' && (
        <ul className="overflow-hidden rounded-panel bg-card shadow-panel" aria-label={s.add.results}>
          {results.map((food) => (
            <li key={food.id}>
              <button
                type="button"
                className={resultRowClass}
                disabled={disabled}
                onClick={() => {
                  onPick(food);
                  done();
                }}
              >
                {food.brand === undefined ? food.name : `${food.name} · ${food.brand}`}
              </button>
            </li>
          ))}
          {showAddRow && (
            <li>
              <button
                type="button"
                className={`${resultRowClass} font-semibold`}
                disabled={disabled}
                onClick={() => {
                  onAddNew(text);
                  done();
                }}
              >
                {s.add.addNew(text.trim())}
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
