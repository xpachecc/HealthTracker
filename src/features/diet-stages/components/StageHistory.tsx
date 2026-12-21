import { Link } from 'react-router-dom';
import { useServices } from '../../../app/providers';
import type { DietStageEntry } from '../../../domain/schemas/diet-stage-entry';
import { dietStageStrings as s } from '../strings';
import { periodRange, periodShort } from './format';
import { stageShortLabel } from './stage-labels';

/** History (AC15, AC16): one row per period, newest first, never merged; each row opens the entry edit screen. */
export function StageHistory({ entries }: { entries: readonly DietStageEntry[] }) {
  const { clock } = useServices();
  const now = clock.now();
  const tz = clock.tz();
  const newestFirst = [...entries].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
  return (
    <section aria-labelledby="stage-history-heading">
      <h2 id="stage-history-heading" className="t-title">
        {s.screen.historyHeading}
      </h2>
      <ol className="stage-history">
        {newestFirst.map((entry) => {
          const label = stageShortLabel(entry.stageCode);
          const range = periodRange(entry, tz);
          return (
            <li key={entry.id}>
              <Link to={`/progress/stage/entry/${entry.id}`} className="stage-history__row">
                <span className="stage-history__line">
                  <span className="t-label">{label}</span>
                  <span className="t-meta">{range}</span>
                  <span className="t-meta">{periodShort(entry, now, tz)}</span>
                </span>
                {entry.notes !== undefined && <span className="stage-history__note">{s.screen.note(entry.notes)}</span>}
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
