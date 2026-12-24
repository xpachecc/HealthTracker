import { Link } from 'react-router-dom';
import { useServices } from '../../../app/providers';
import type { DietStageEntry } from '../../../domain/schemas/diet-stage-entry';
import { dietStageStrings as s } from '../strings';
import { periodRange, periodShort } from './format';
import { stageShortLabel } from './stage-labels';
import { entryLinkClass, labelClass, listCardClass, metaClass, rowClass } from '../../../ui/classes';
import { Icon } from '../../../ui/Icon';

/** History (AC15, AC16): one row per period, newest first, never merged; each row opens the entry edit screen. */
export function StageHistory({ entries }: { entries: readonly DietStageEntry[] }) {
  const { clock } = useServices();
  const now = clock.now();
  const tz = clock.tz();
  const newestFirst = [...entries].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
  return (
    <section aria-labelledby="stage-history-heading" className="flex flex-col gap-3">
      <h2 id="stage-history-heading" className="text-title">
        {s.screen.historyHeading}
      </h2>
      <ol className={listCardClass}>
        {newestFirst.map((entry) => {
          const label = stageShortLabel(entry.stageCode);
          const range = periodRange(entry, tz);
          return (
            <li key={entry.id} className={`${rowClass} pe-4`}>
              <Link to={`/progress/stage/entry/${entry.id}`} className={entryLinkClass}>
                <span className="flex flex-wrap gap-x-3 gap-y-1">
                  <span className={labelClass}>{label}</span>
                  <span className={metaClass}>{range}</span>
                  <span className={metaClass}>{periodShort(entry, now, tz)}</span>
                </span>
                {entry.notes !== undefined && <span className="text-muted-foreground">{s.screen.note(entry.notes)}</span>}
              </Link>
              <span className="flex text-muted-foreground">
                <Icon name="chevron-right" />
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
