import { useId, useRef, type KeyboardEvent } from 'react';
import { uiStrings } from './strings';

export type ScalePolarity = 'symptom' | 'positive';

export interface ScalePickerProps {
  label: string;
  value: number | undefined;
  onChange(value: number | undefined): void;
  /** Which default anchor words to use (UX §3.5): symptom/pain or positive scales. */
  polarity: ScalePolarity;
  /** Anchor texts above the grid; default "0 = <word>" / "10 = <word>". */
  anchors?: { low: string; high: string };
}

const ROWS = [
  [0, 1, 2, 3, 4, 5],
  [6, 7, 8, 9, 10],
];

/**
 * 0–10 scale (UX §3.5): two rows, unset by default, "Clear" returns to unset, radiogroup semantics with arrow keys,
 * selection shown by fill + ✓ + bold (never colour alone), no colour gradient by value.
 */
export function ScalePicker({ label, value, onChange, polarity, anchors }: ScalePickerProps) {
  const labelId = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const words = uiStrings.scaleWords[polarity];
  const wordFor = (n: number) => words[n] ?? '';
  const low = anchors?.low ?? `0 = ${wordFor(0)}`;
  const high = anchors?.high ?? `10 = ${wordFor(10)}`;
  const tabStop = value ?? 0;

  const onKeyDown = (event: KeyboardEvent, n: number) => {
    const delta = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (delta === 0) return;
    event.preventDefault();
    const next = Math.min(10, Math.max(0, n + delta));
    onChange(next);
    refs.current[next]?.focus();
  };

  return (
    <div className="ui-scale">
      <div className="ui-scale__header">
        <span id={labelId} className="t-label">
          {label}
        </span>
        <span className="t-numeral-lg" aria-hidden="true">
          {value ?? ''}
        </span>
      </div>
      <div className="ui-scale__anchors t-meta">
        <span>{low}</span>
        <span>{high}</span>
      </div>
      <div className="ui-scale__grid" role="radiogroup" aria-labelledby={labelId}>
        {ROWS.map((row, rowIndex) => (
          <div key={rowIndex} className="ui-scale__row">
            {row.map((n) => {
              const checked = value === n;
              return (
                <button
                  key={n}
                  ref={(element) => {
                    refs.current[n] = element;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  aria-label={`${n}, ${wordFor(n).toLowerCase()}`}
                  tabIndex={n === tabStop ? 0 : -1}
                  className={checked ? 'ui-scale__cell ui-scale__cell--checked' : 'ui-scale__cell'}
                  onClick={() => onChange(n)}
                  onKeyDown={(event) => onKeyDown(event, n)}
                >
                  {n}
                  {checked && <span aria-hidden="true">✓</span>}
                </button>
              );
            })}
            {rowIndex === 1 && (
              <button type="button" className="ui-scale__cell ui-scale__clear" onClick={() => onChange(undefined)}>
                {uiStrings.clear}
              </button>
            )}
          </div>
        ))}
      </div>
      <p className="ui-scale__readout t-meta" aria-live="polite">
        {value === undefined ? '' : `${value} · ${wordFor(value)}`}
      </p>
    </div>
  );
}
