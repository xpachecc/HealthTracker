// Quick-add sheet Repeat row (spec 004 AC3; UX §6.3): "Repeat yesterday's lunch" → `/log/meal/new?repeat=<id>`.
import { useNavigate } from 'react-router-dom';
import { useRepeatSource } from '../hooks/useRepeatSource';
import { mealStrings as s } from '../strings';
import { chipClass } from '../../../ui/classes';

export function RepeatChip({ onClose }: { onClose(): void }) {
  const navigate = useNavigate();
  const source = useRepeatSource();
  if (source === undefined) return null;
  return (
    <button
      type="button"
      className={chipClass()}
      onClick={() => {
        onClose();
        navigate(`/log/meal/new?repeat=${source.id}`);
      }}
    >
      <span aria-hidden="true">↻ </span>
      {s.repeat.chip(s.mealType[source.mealType])}
    </button>
  );
}
