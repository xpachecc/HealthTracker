// `diet` module Journal source (spec 016 FR-2): the stage on a day, or the change when it changed that day.
import type { JournalContribution, JournalSource } from '../../application/modules/types';
import { localDateOf } from '../../domain/dates/local-date';
import { stageOnDate } from '../../domain/diet/stage-at';
import { StageOnDay } from './components/StageJournalRows';
import { stageShortLabel } from './components/stage-labels';
import { dietStageStrings as s } from './strings';

export const dietStageJournalContributions: JournalContribution[] = [
  { id: 'stage', order: 5, slot: 'journal-day', component: StageOnDay },
];

export const dietStageJournalSources: JournalSource[] = [
  {
    id: 'stages',
    order: 40,
    background: true,
    dates: async ({ repos, clock }, limit) => {
      const history = await repos.dietStages.listLive();
      const dates = new Set(history.map((entry) => localDateOf(entry.startedAt, clock.tz())));
      return [...dates].sort().reverse().slice(0, limit);
    },
    label: async ({ repos, clock }, date) => {
      const history = await repos.dietStages.listLive();
      const tz = clock.tz();
      const entry = stageOnDate(history, date, tz, clock.now());
      if (entry === undefined) return undefined;
      if (localDateOf(entry.startedAt, tz) !== date) return stageShortLabel(entry.stageCode);
      const text = entry.direction === 'start' ? s.journal.started : s.journal.moved;
      return text(s.stage.glyph[entry.stageCode], s.stage.short[entry.stageCode]);
    },
  },
];
