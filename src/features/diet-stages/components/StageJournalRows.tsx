// The stage on a Journal day (spec 003 AC17; UX §6.8). The list of days says it in one line: see `../contributions`.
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

/** The stage line of a Journal day (spec 016 FR-2): what changed that day, else the stage it was on. */
export function StageOnDay({ date }: { date: LocalDateString }) {
  const { clock } = useServices();
  const history = useStageHistory();
  const changed = history?.some((entry) => localDateOf(entry.startedAt, clock.tz()) === date);
  return changed ? <StageJournalRows date={date} /> : <StageDayLabel date={date} />;
}
