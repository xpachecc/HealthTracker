// Journal contributions (spec 003 AC17; UX §6.8). The Journal day list has no owning spec yet (master plan gap: "plans
// add minimal row contributions only"), so these are exported for the spec that builds it to place in each day row.
import { useServices } from '../../../app/providers';
import { localDateOf } from '../../../domain/dates/local-date';
import { stageOnDate } from '../../../domain/diet/stage-at';
import type { LocalDateString } from '../../../domain/schemas/common';
import { useStageHistory } from '../hooks/useStageHistory';
import { dietStageStrings as s } from '../strings';
import { stageShortLabel } from './stage-labels';
import { listClass, metaClass } from '../../../ui/classes';

/** Stage entries that started on local day `date`: "⑤ Moved to Soft foods" (first entry: "⑤ Started Soft foods"). */
export function StageJournalRows({ date }: { date: LocalDateString }) {
  const { clock } = useServices();
  const history = useStageHistory();
  if (history === undefined) return null;
  const tz = clock.tz();
  const rows = history.filter((entry) => localDateOf(entry.startedAt, tz) === date);
  if (rows.length === 0) return null;
  return (
    <ul className={listClass}>
      {rows.map((entry) => {
        const glyph = s.stage.glyph[entry.stageCode];
        const name = s.stage.short[entry.stageCode];
        return (
          <li key={entry.id}>
            {entry.direction === 'start' ? s.journal.started(glyph, name) : s.journal.moved(glyph, name)}
          </li>
        );
      })}
    </ul>
  );
}

/** Stage open at the end of local day `date` (or now, for today), e.g. "⑤ Soft foods"; nothing before the first entry. */
export function StageDayLabel({ date }: { date: LocalDateString }) {
  const { clock } = useServices();
  const history = useStageHistory();
  if (history === undefined) return null;
  const entry = stageOnDate(history, date, clock.tz(), clock.now());
  return entry === undefined ? null : <span className={metaClass}>{stageShortLabel(entry.stageCode)}</span>;
}
